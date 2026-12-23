package com.gymdiettracker.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Saves or shares a file the user exports (src/native/fileExport.ts). A WebView ignores web downloads, so the
 * file arrives here in pieces (a backup with photos is too big for one message), waits in the app's private
 * cache, and is then written where the user chooses or handed to the app they pick.
 */
@CapacitorPlugin(name = "FileExport")
public class FileExportPlugin extends Plugin {

    private static final String DIR = "export";

    @Override
    public void load() {
        clear();
    }

    /** Starts a new file, dropping any earlier one. */
    @PluginMethod
    public void begin(PluginCall call) {
        clear();
        File file = file(call);
        if (!file.getParentFile().exists() && !file.getParentFile().mkdirs()) {
            call.reject("There’s no room to prepare the file");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void append(PluginCall call) {
        try (FileOutputStream out = new FileOutputStream(file(call), true)) {
            out.write(Base64.decode(call.getString("base64", ""), Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            clear();
            call.reject("There isn’t enough free space on this phone", e);
        }
    }

    /** Opens Android's save screen. Resolves with `saved: false` when the user backs out. */
    @PluginMethod
    public void save(PluginCall call) {
        if (!complete(call)) {
            call.reject("The file couldn’t be prepared. Please try again");
            return;
        }
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("mime", "application/octet-stream"))
            .putExtra(Intent.EXTRA_TITLE, file(call).getName());
        try {
            startActivityForResult(call, i, "placeChosen");
        } catch (ActivityNotFoundException e) {
            call.reject("This phone has no screen for saving files");
        }
    }

    @ActivityCallback
    private void placeChosen(PluginCall call, ActivityResult result) {
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (call == null) {
            // Android closed the app meanwhile, so the file is gone: don't leave an empty one that looks like a backup.
            if (uri != null) discardIfEmpty(uri);
            return;
        }
        if (uri == null) {
            clear();
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        execute(() -> {
            File file = file(call);
            if (!complete(call)) {
                discardIfEmpty(uri);
                call.reject("The file couldn’t be prepared. Please try again");
                return;
            }
            try {
                if (copy(file, uri) != file.length()) throw new IOException("Not everything was written");
                call.resolve(new JSObject().put("saved", true).put("name", nameOf(uri, file.getName())));
            } catch (Exception e) {
                discard(uri);
                call.reject("The file couldn’t be written there. Try another place", e);
            } finally {
                clear();
            }
        });
    }

    /** The share sheet. Android doesn't say what the other app did with the file. */
    @PluginMethod
    public void share(PluginCall call) {
        try {
            File file = file(call);
            if (!complete(call)) throw new IOException("The file is incomplete");
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType(call.getString("mime", "application/octet-stream"))
                .putExtra(Intent.EXTRA_STREAM, uri)
                .putExtra(Intent.EXTRA_SUBJECT, file.getName())
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri("", uri));
            getActivity().startActivity(Intent.createChooser(send, file.getName()));
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn’t open the share screen", e);
        }
    }

    /** Removes the private copy (used by "Delete all my data"). */
    @PluginMethod
    public void discardCopy(PluginCall call) {
        clear();
        call.resolve();
    }

    /** Every piece arrived. */
    private boolean complete(PluginCall call) {
        File file = file(call);
        return file.exists() && file.length() == call.getData().optLong("size", -1);
    }

    private long copy(File from, Uri to) throws IOException {
        long total = 0;
        try (InputStream in = new FileInputStream(from); OutputStream out = open(to)) {
            byte[] buffer = new byte[64 * 1024];
            for (int n; (n = in.read(buffer)) > 0; total += n) out.write(buffer, 0, n);
            out.flush();
        }
        return total;
    }

    private OutputStream open(Uri uri) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        OutputStream out;
        try {
            // Also empties a longer file the user chose to replace.
            out = resolver.openOutputStream(uri, "wt");
        } catch (FileNotFoundException | IllegalArgumentException | UnsupportedOperationException e) {
            out = resolver.openOutputStream(uri, "w");
        }
        if (out == null) throw new IOException("Can’t write there");
        return out;
    }

    /** The name it was saved under: Android adds "(1)" when the name is taken. */
    private String nameOf(Uri uri, String fallback) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (Exception e) {
            // Only used in the message.
        }
        return fallback;
    }

    /** Only a file Android just made for us: the user may have chosen one of their own to replace. */
    private void discardIfEmpty(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.SIZE }, null, null, null)) {
            if (c == null || !c.moveToFirst() || c.isNull(0) || c.getLong(0) > 0) return;
        } catch (Exception e) {
            return;
        }
        discard(uri);
    }

    private void discard(Uri uri) {
        try {
            DocumentsContract.deleteDocument(getContext().getContentResolver(), uri);
        } catch (Exception e) {
            // Some places don't allow it.
        }
    }

    /** The private copy. The name is stripped to safe characters, so it can't point outside the folder. */
    private File file(PluginCall call) {
        String name = call.getString("name", "").replaceAll("[^A-Za-z0-9._-]", "").replaceAll("^\\.+", "");
        return new File(dir(getContext()), name.isEmpty() ? "gym-diet-export" : name);
    }

    private static File dir(Context c) {
        return new File(c.getCacheDir(), DIR);
    }

    private void clear() {
        File[] files = dir(getContext()).listFiles();
        if (files != null) for (File f : files) f.delete();
    }
}
