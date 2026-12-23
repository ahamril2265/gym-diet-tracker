package com.gymdiettracker.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // App-local plugins must be registered before the bridge starts.
        registerPlugin(WorkoutClockPlugin.class);
        registerPlugin(CameraTempPlugin.class);
        registerPlugin(ShareImagePlugin.class);
        registerPlugin(FileExportPlugin.class);
        registerPlugin(SoundsPlugin.class);
        registerPlugin(HomeWidgetPlugin.class);
        super.onCreate(savedInstanceState);
        // Only the "r8test" build: lets automated tests inspect the shrunk app. Never true in release.
        if (BuildConfig.FORCE_WEBVIEW_DEBUG) android.webkit.WebView.setWebContentsDebuggingEnabled(true);
    }
}
