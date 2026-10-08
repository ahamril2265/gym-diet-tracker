package com.gymdiettracker.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

/**
 * The live workout notification and the rest-over alarm, shared by the plugin (driven by the web app)
 * and the receiver (notification buttons and the alarm, which run even when the app is closed).
 *
 * Battery: nothing here runs on a timer. The ticking clock is drawn by Android itself from the
 * notification's chronometer, and the rest alarm is a single AlarmManager wake-up.
 */
final class WorkoutClock {

    static final String CHANNEL_ONGOING = "workout_clock";
    static final String CHANNEL_ALERT = "rest_alert";
    static final int ONGOING_ID = 7301;
    static final int ALERT_ID = 7302;

    static final String ACTION_ADD = "com.gymdiettracker.app.REST_ADD";
    static final String ACTION_SKIP = "com.gymdiettracker.app.REST_SKIP";
    static final String ACTION_DONE = "com.gymdiettracker.app.REST_DONE";
    static final String EXTRA_ROUTE = "gdtRoute";

    private static final String PREFS = "workout_clock";
    private static final long ADD_MS = 15_000;

    /** True while the app is on screen; the web app then sounds the rest alert itself. */
    static volatile boolean appVisible = false;

    interface Listener {
        void onRestChanged(long restEndAt, long restTotalMs);
    }

    /** Set by the plugin while the app process is alive, so the web app hears about button presses. */
    static volatile Listener listener;

    static final class State {
        String workoutId;
        String title;
        long startedAt;
        /** 0 = not resting. */
        long restEndAt;
        long restTotalMs;
        /** e.g. "Bench Press · set 3 of 4"; may be null. */
        String nextLabel;
    }

    private WorkoutClock() {}

    // ------------------------------------------------------------------ state

    static State load(Context c) {
        SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String id = p.getString("workoutId", null);
        if (id == null) return null;
        State s = new State();
        s.workoutId = id;
        s.title = p.getString("title", "Workout");
        s.startedAt = p.getLong("startedAt", System.currentTimeMillis());
        s.restEndAt = p.getLong("restEndAt", 0);
        s.restTotalMs = p.getLong("restTotalMs", 0);
        s.nextLabel = p.getString("nextLabel", null);
        return s;
    }

    static void save(Context c, State s) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString("workoutId", s.workoutId)
            .putString("title", s.title)
            .putLong("startedAt", s.startedAt)
            .putLong("restEndAt", s.restEndAt)
            .putLong("restTotalMs", s.restTotalMs)
            .putString("nextLabel", s.nextLabel)
            .apply();
    }

    static void clear(Context c) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        cancelAlarm(c);
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        nm.cancel(ONGOING_ID);
        nm.cancel(ALERT_ID);
    }

    // ------------------------------------------------------------------ actions

    static void addRest(Context c) {
        State s = load(c);
        if (s == null) return;
        long now = System.currentTimeMillis();
        if (s.restEndAt <= now) return;
        s.restEndAt += ADD_MS;
        s.restTotalMs += ADD_MS;
        save(c, s);
        afterChange(c, s);
    }

    static void skipRest(Context c) {
        State s = load(c);
        if (s == null) return;
        s.restEndAt = 0;
        save(c, s);
        afterChange(c, s);
    }

    /** The alarm fired. Shows the alert unless the app is open (it beeps itself then). */
    static void restDone(Context c) {
        State s = load(c);
        if (s == null || s.restEndAt == 0) return;
        if (s.restEndAt > System.currentTimeMillis() + 1000) {
            // Extended since the alarm was set: wait for the new end.
            scheduleAlarm(c);
            return;
        }
        s.restEndAt = 0;
        save(c, s);
        render(c);
        if (!appVisible) postAlert(c, s);
        Listener l = listener;
        if (l != null) l.onRestChanged(0, s.restTotalMs);
    }

    private static void afterChange(Context c, State s) {
        scheduleAlarm(c);
        render(c);
        Listener l = listener;
        if (l != null) l.onRestChanged(s.restEndAt, s.restTotalMs);
    }

    // ------------------------------------------------------------------ notifications

    static void ensureChannels(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;

        NotificationChannel ongoing = new NotificationChannel(CHANNEL_ONGOING, "Workout clock", NotificationManager.IMPORTANCE_LOW);
        ongoing.setDescription("Live workout time and rest countdown while a workout is running");
        ongoing.setShowBadge(false);
        ongoing.setSound(null, null);
        nm.createNotificationChannel(ongoing);

        NotificationChannel alert = new NotificationChannel(CHANNEL_ALERT, "Rest over", NotificationManager.IMPORTANCE_HIGH);
        alert.setDescription("Sound and vibration when your rest between sets ends");
        alert.enableVibration(true);
        alert.setVibrationPattern(new long[] { 0, 300, 120, 300 });
        alert.setSound(
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
            new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).build()
        );
        nm.createNotificationChannel(alert);
    }

    static boolean canPost(Context c) {
        if (Build.VERSION.SDK_INT >= 33) {
            return ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
        }
        return NotificationManagerCompat.from(c).areNotificationsEnabled();
    }

    /** Posts (or updates) the ongoing notification for the current state, or removes it. */
    @SuppressWarnings("MissingPermission")
    static void render(Context c) {
        State s = load(c);
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        if (s == null) {
            nm.cancel(ONGOING_ID);
            return;
        }
        if (!canPost(c)) return;
        ensureChannels(c);

        boolean resting = s.restEndAt > System.currentTimeMillis();
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL_ONGOING)
            .setSmallIcon(R.drawable.ic_stat_flame)
            .setColor(0xFFFFB627)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setContentIntent(openApp(c, "/workout/" + s.workoutId, 0));

        if (resting) {
            // A new rest makes any earlier "Rest over" alert stale.
            nm.cancel(ALERT_ID);
            b.setWhen(s.restEndAt)
                .setContentTitle("Rest · " + s.title)
                .addAction(0, "+15 s", broadcast(c, ACTION_ADD, 1))
                .addAction(0, "Skip rest", broadcast(c, ACTION_SKIP, 2));
            String next = s.nextLabel != null ? "Next: " + s.nextLabel : "Next set when the timer ends";
            if (canScheduleExact(c)) {
                b.setChronometerCountDown(true).setContentText(next);
            } else {
                // Without "Alarms & reminders" Android may deliver the rest-over alarm a minute late, and a
                // countdown would run past zero while it waits. Show the end time instead.
                String at = java.text.DateFormat.getTimeInstance(java.text.DateFormat.MEDIUM).format(new java.util.Date(s.restEndAt));
                b.setUsesChronometer(false).setContentText("Rest ends at " + at + " · " + next);
            }
        } else {
            b.setWhen(s.startedAt)
                .setChronometerCountDown(false)
                .setContentTitle(s.title + " · in progress")
                .setContentText(s.nextLabel != null ? "Up next: " + s.nextLabel : "Tap to return to your workout");
        }
        nm.notify(ONGOING_ID, b.build());
    }

    @SuppressWarnings("MissingPermission")
    static void postAlert(Context c, State s) {
        if (!canPost(c)) return;
        ensureChannels(c);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL_ALERT)
            .setSmallIcon(R.drawable.ic_stat_flame)
            .setColor(0xFFFFB627)
            .setContentTitle("Rest over — go!")
            .setContentText(s.nextLabel != null ? "Next: " + s.nextLabel : s.title)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setDefaults(NotificationCompat.DEFAULT_SOUND)
            .setVibrate(new long[] { 0, 300, 120, 300 })
            .setAutoCancel(true)
            .setTimeoutAfter(2 * 60_000)
            .setContentIntent(openApp(c, "/workout/" + s.workoutId, 3));
        NotificationManagerCompat.from(c).notify(ALERT_ID, b.build());
    }

    // ------------------------------------------------------------------ alarm

    static void scheduleAlarm(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent pi = broadcast(c, ACTION_DONE, 4);
        am.cancel(pi);
        State s = load(c);
        if (s == null || s.restEndAt <= System.currentTimeMillis()) return;
        if (canScheduleExact(c)) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, s.restEndAt, pi);
        } else {
            // Without the exact-alarm permission Android may deliver this a little late.
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, s.restEndAt, pi);
        }
    }

    static void cancelAlarm(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am != null) am.cancel(broadcast(c, ACTION_DONE, 4));
    }

    static boolean canScheduleExact(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager am = c.getSystemService(AlarmManager.class);
        return am != null && am.canScheduleExactAlarms();
    }

    // ------------------------------------------------------------------ intents

    private static PendingIntent broadcast(Context c, String action, int requestCode) {
        Intent i = new Intent(c, WorkoutClockReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(c, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent openApp(Context c, String route, int requestCode) {
        Intent i = new Intent(c, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA_ROUTE, route);
        return PendingIntent.getActivity(c, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
