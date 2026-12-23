package com.gymdiettracker.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Bridge from the web app (src/native/homeWidget.ts) to the home screen widget. */
@CapacitorPlugin(name = "HomeWidget")
public class HomeWidgetPlugin extends Plugin {

    /** Saves what the widget shows (`null` clears it) and redraws any that are on the home screen. */
    @PluginMethod
    public void update(PluginCall call) {
        HomeWidget.save(getContext(), call.getString("data"));
        HomeWidget.renderAll(getContext());
        call.resolve();
    }

    /** Asks Android to add the widget; the person confirms in the home screen's own dialog. */
    @PluginMethod
    public void pin(PluginCall call) {
        AppWidgetManager m = AppWidgetManager.getInstance(getContext());
        boolean asked = m != null && m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(getContext(), HomeWidget.class), null, null);
        JSObject o = new JSObject();
        o.put("asked", asked);
        call.resolve(o);
    }
}
