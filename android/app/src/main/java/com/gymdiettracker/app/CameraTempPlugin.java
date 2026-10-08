package com.gymdiettracker.app;

import android.content.Context;
import android.os.Environment;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

/**
 * When a photo is taken from a file input (progress photos, meal and label scans), the WebView's camera
 * flow writes the full-size picture to this app's Pictures folder and never removes it. The app keeps
 * only its own compressed copy in the database, so these originals are deleted: on every start, after
 * each photo has been read, and by "Delete all my data". Otherwise body photos would pile up on the phone
 * outside the app's control.
 */
@CapacitorPlugin(name = "CameraTemp")
public class CameraTempPlugin extends Plugin {

    @Override
    public void load() {
        clear(getContext());
    }

    @PluginMethod
    public void clear(PluginCall call) {
        JSObject o = new JSObject();
        o.put("deleted", clear(getContext()));
        call.resolve(o);
    }

    static int clear(Context c) {
        File dir = c.getExternalFilesDir(Environment.DIRECTORY_PICTURES);
        if (dir == null) return 0;
        File[] files = dir.listFiles();
        if (files == null) return 0;
        int n = 0;
        for (File f : files) {
            if (f.isFile() && f.delete()) n++;
        }
        return n;
    }
}
