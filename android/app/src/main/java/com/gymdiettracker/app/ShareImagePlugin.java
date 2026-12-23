package com.gymdiettracker.app;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;

/**
 * Shares one PNG (an achievement card) through Android's share sheet. The WebView can't share files itself, so
 * the image is written to the app's private cache and handed over with a temporary read grant, only to the app
 * the user picks. Only the latest card is kept; the folder is emptied on every start.
 */
@CapacitorPlugin(name = "ShareImage")
public class ShareImagePlugin extends Plugin {

    private static final String DIR = "shared";
    private static final int MAX_BYTES = 8 * 1024 * 1024;

    @Override
    public void load() {
        clear(getContext());
    }

    @PluginMethod
    public void share(PluginCall call) {
        String data = call.getString("base64");
        if (data == null || data.isEmpty()) {
            call.reject("base64 is required");
            return;
        }
        String text = call.getString("text", "");
        String title = call.getString("title", "Share");
        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            if (bytes.length > MAX_BYTES) {
                call.reject("Image too large");
                return;
            }
            Context c = getContext();
            File dir = clear(c);
            if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("Can't create share folder");
            File file = new File(dir, "gym-diet-tracker.png");
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(bytes);
            }
            Uri uri = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType("image/png")
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            if (!text.isEmpty()) send.putExtra(Intent.EXTRA_TEXT, text);
            // Lets the share sheet show the picture as a preview.
            send.setClipData(ClipData.newRawUri("", uri));
            getActivity().startActivity(Intent.createChooser(send, title));
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn't share the image", e);
        }
    }

    /** Empties the share folder and returns it. */
    static File clear(Context c) {
        File dir = new File(c.getCacheDir(), DIR);
        File[] files = dir.listFiles();
        if (files != null) for (File f : files) f.delete();
        return dir;
    }
}
