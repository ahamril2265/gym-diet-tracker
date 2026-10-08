package com.gymdiettracker.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Bridge from the web app (src/native/workoutClock.ts) to the live workout notification, the rest alarm,
 * keep-screen-on and the exact-alarm setting.
 */
@CapacitorPlugin(name = "WorkoutClock")
public class WorkoutClockPlugin extends Plugin {

    private String pendingRoute;

    @Override
    public void load() {
        WorkoutClock.ensureChannels(getContext());
        captureRoute(getActivity().getIntent());
        WorkoutClock.listener = (restEndAt, restTotalMs) -> {
            JSObject o = new JSObject();
            o.put("restEndAt", restEndAt > 0 ? restEndAt : null);
            o.put("restTotalMs", restTotalMs);
            notifyListeners("restChanged", o);
        };
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        captureRoute(intent);
        if (pendingRoute != null) {
            JSObject o = new JSObject();
            o.put("route", pendingRoute);
            pendingRoute = null;
            notifyListeners("openRoute", o);
        }
    }

    @Override
    protected void handleOnResume() {
        WorkoutClock.appVisible = true;
        // The user may have just allowed "Alarms & reminders" in Settings: re-arm the rest alarm as exact
        // and switch the notification back to a live countdown.
        WorkoutClock.scheduleAlarm(getContext());
        WorkoutClock.render(getContext());
    }

    @Override
    protected void handleOnPause() {
        WorkoutClock.appVisible = false;
    }

    @Override
    protected void handleOnDestroy() {
        WorkoutClock.appVisible = false;
        WorkoutClock.listener = null;
    }

    private void captureRoute(Intent intent) {
        if (intent == null) return;
        String route = intent.getStringExtra(WorkoutClock.EXTRA_ROUTE);
        if (route != null && route.startsWith("/")) pendingRoute = route;
        intent.removeExtra(WorkoutClock.EXTRA_ROUTE);
    }

    /** Shows or updates the live notification and (re)schedules the rest alarm. */
    @PluginMethod
    public void show(PluginCall call) {
        String workoutId = call.getString("workoutId");
        Long startedAt = longOf(call, "startedAt");
        if (workoutId == null || startedAt == null) {
            call.reject("workoutId and startedAt are required");
            return;
        }
        WorkoutClock.State s = new WorkoutClock.State();
        s.workoutId = workoutId;
        s.title = call.getString("title", "Workout");
        s.startedAt = startedAt;
        Long restEndAt = longOf(call, "restEndAt");
        s.restEndAt = restEndAt != null ? restEndAt : 0;
        Long restTotalMs = longOf(call, "restTotalMs");
        s.restTotalMs = restTotalMs != null ? restTotalMs : 0;
        s.nextLabel = call.getString("nextLabel");
        // The web app's own timer often sees a rest end before the alarm does (its process is still alive in
        // the background) and reports "not resting", which cancels the alarm. If that happens while the app
        // is off screen, the rest ended naturally (not skipped in the app), so ring the alert here instead.
        WorkoutClock.State prev = WorkoutClock.load(getContext());
        boolean endedNaturally =
            prev != null && workoutId.equals(prev.workoutId) && prev.restEndAt > 0 && prev.restEndAt <= System.currentTimeMillis() + 1500 && s.restEndAt == 0;
        WorkoutClock.save(getContext(), s);
        if (endedNaturally && !WorkoutClock.appVisible) WorkoutClock.postAlert(getContext(), prev);
        WorkoutClock.scheduleAlarm(getContext());
        WorkoutClock.render(getContext());
        call.resolve();
    }

    /**
     * PluginCall.getLong only accepts values JSON parsed as Long; small numbers (e.g. a 90 000 ms rest)
     * arrive as Integer and large ones may be Double, so accept any number.
     */
    private static Long longOf(PluginCall call, String key) {
        Object v = call.getData().opt(key);
        return v instanceof Number ? ((Number) v).longValue() : null;
    }

    @PluginMethod
    public void hide(PluginCall call) {
        WorkoutClock.clear(getContext());
        call.resolve();
    }

    /** Rest state as the notification buttons / alarm left it, for syncing when the app comes back. */
    @PluginMethod
    public void getState(PluginCall call) {
        WorkoutClock.State s = WorkoutClock.load(getContext());
        JSObject o = new JSObject();
        o.put("active", s != null);
        o.put("restEndAt", s != null && s.restEndAt > 0 ? s.restEndAt : null);
        o.put("restTotalMs", s != null ? s.restTotalMs : 0);
        call.resolve(o);
    }

    /** The screen a tapped notification asked to open, once. */
    @PluginMethod
    public void consumeRoute(PluginCall call) {
        JSObject o = new JSObject();
        o.put("route", pendingRoute);
        pendingRoute = null;
        call.resolve(o);
    }

    @PluginMethod
    public void setKeepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    @PluginMethod
    public void exactAlarmStatus(PluginCall call) {
        JSObject o = new JSObject();
        o.put("granted", WorkoutClock.canScheduleExact(getContext()));
        call.resolve(o);
    }

    /** Android 12+: opens the "Alarms & reminders" setting for this app. */
    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Intent i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        }
        call.resolve();
    }
}
