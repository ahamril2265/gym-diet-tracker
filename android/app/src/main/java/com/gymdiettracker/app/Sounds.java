package com.gymdiettracker.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetFileDescriptor;
import android.content.res.Resources;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;

/**
 * The sounds chosen in Me → Sounds, for notifications that ring while the app is closed.
 *
 * Android fixes a channel's sound when the channel is created, so every choice gets its own channel id and the
 * channels of earlier choices are removed.
 */
final class Sounds {

    private static final String PREFS = "sounds";
    private static final String REST_PREFIX = "rest_alert";
    private static final String REMINDER_PREFIX = "reminders";
    private static final long[] REST_VIBRATION = { 0, 300, 120, 300 };

    private Sounds() {}

    static void save(Context c, String rest, String restUri, boolean restVibrate, String reminder, String reminderUri) {
        prefs(c)
            .edit()
            .putString("rest", rest)
            .putString("restUri", restUri)
            .putBoolean("restVibrate", restVibrate)
            .putString("reminder", reminder)
            .putString("reminderUri", reminderUri)
            .apply();
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** The sound to play; null = silent. A phone sound that's gone falls back to the phone's default. */
    static Uri uriFor(Context c, String id, String phoneUri) {
        switch (id) {
            case "silent":
                return null;
            case "phone":
                Uri u = phoneUri == null ? null : Uri.parse(phoneUri);
                return u != null && canOpen(c, u) ? u : phoneDefault();
            case "beeps":
                return raw(c, R.raw.tone_beeps);
            case "bell":
                return raw(c, R.raw.tone_bell);
            case "whistle":
                return raw(c, R.raw.tone_whistle);
            case "chime":
                return raw(c, R.raw.tone_chime);
            case "gong":
                return raw(c, R.raw.tone_gong);
            case "buzzer":
                return raw(c, R.raw.tone_buzzer);
            default:
                return phoneDefault();
        }
    }

    private static Uri phoneDefault() {
        return RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
    }

    /** By name, not number: resource numbers can change in an app update, and the channel keeps this address. */
    private static Uri raw(Context c, int res) {
        Resources r = c.getResources();
        return Uri.parse("android.resource://" + c.getPackageName() + "/" + r.getResourceTypeName(res) + "/" + r.getResourceEntryName(res));
    }

    static boolean canOpen(Context c, Uri u) {
        try (AssetFileDescriptor f = c.getContentResolver().openAssetFileDescriptor(u, "r")) {
            return f != null;
        } catch (Exception e) {
            return false;
        }
    }

    // ------------------------------------------------------------------ channels

    /** The "Rest over" channel for the current choice, created if needed. */
    static String restChannel(Context c) {
        SharedPreferences p = prefs(c);
        boolean vibrate = p.getBoolean("restVibrate", true);
        Uri sound = uriFor(c, p.getString("rest", "beeps"), p.getString("restUri", null));
        String id = REST_PREFIX + "_" + Integer.toHexString((sound + "|" + vibrate).hashCode());
        NotificationChannel ch = new NotificationChannel(id, "Rest over", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Sound and vibration when your rest between sets ends");
        ch.enableVibration(vibrate);
        if (vibrate) ch.setVibrationPattern(REST_VIBRATION);
        create(c, ch, sound, REST_PREFIX);
        return id;
    }

    /** The reminders channel for the current choice, created if needed. The phone's default keeps the original id. */
    static String reminderChannel(Context c) {
        SharedPreferences p = prefs(c);
        String choice = p.getString("reminder", "default");
        Uri sound = uriFor(c, choice, p.getString("reminderUri", null));
        String id = "default".equals(choice) ? REMINDER_PREFIX : REMINDER_PREFIX + "_" + Integer.toHexString(String.valueOf(sound).hashCode());
        NotificationChannel ch = new NotificationChannel(id, "Reminders", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Workout, weigh-in and water reminders");
        ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        create(c, ch, sound, REMINDER_PREFIX);
        return id;
    }

    private static void create(Context c, NotificationChannel ch, Uri sound, String prefix) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        if (nm.getNotificationChannel(ch.getId()) == null) {
            AudioAttributes attrs = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_EVENT).build();
            ch.setSound(sound, sound == null ? null : attrs);
            try {
                nm.createNotificationChannel(ch);
            } catch (SecurityException e) {
                // Android won't let this app use that sound file.
                ch.setSound(phoneDefault(), attrs);
                nm.createNotificationChannel(ch);
            }
        }
        for (NotificationChannel old : nm.getNotificationChannels()) {
            if (old.getId().startsWith(prefix) && !old.getId().equals(ch.getId())) nm.deleteNotificationChannel(old.getId());
        }
    }
}
