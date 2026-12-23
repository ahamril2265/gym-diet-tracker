package com.gymdiettracker.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Bridge from the web app (src/native/sounds.ts): notification sounds, the phone's sound picker and playing its sounds. */
@CapacitorPlugin(name = "Sounds")
public class SoundsPlugin extends Plugin {

    /** Ringtones can last minutes; an alert shouldn't. */
    private static final long MAX_PLAY_MS = 8_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable stopper = this::release;
    private MediaPlayer player;

    /** Saves the choices and creates their notification channels. */
    @PluginMethod
    public void apply(PluginCall call) {
        Sounds.save(
            getContext(),
            call.getString("rest", "beeps"),
            call.getString("restUri"),
            Boolean.TRUE.equals(call.getBoolean("restVibrate", true)),
            call.getString("reminder", "default"),
            call.getString("reminderUri")
        );
        Sounds.restChannel(getContext());
        JSObject o = new JSObject();
        o.put("reminderChannel", Sounds.reminderChannel(getContext()));
        call.resolve(o);
    }

    /** Plays a sound once with the app open, at `volume` (0-1) of the media volume. */
    @PluginMethod
    public void play(PluginCall call) {
        Uri uri = Sounds.uriFor(getContext(), call.getString("id", "default"), call.getString("uri"));
        float volume = Math.max(0f, Math.min(1f, call.getFloat("volume", 1f)));
        main.post(() -> {
            release();
            if (uri == null) {
                call.resolve();
                return;
            }
            MediaPlayer p = new MediaPlayer();
            player = p;
            try {
                p.setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                );
                p.setVolume(volume, volume);
                p.setOnPreparedListener(MediaPlayer::start);
                p.setOnCompletionListener((x) -> {
                    if (player == x) release();
                });
                p.setDataSource(getContext(), uri);
                p.prepareAsync();
                main.postDelayed(stopper, MAX_PLAY_MS);
                call.resolve();
            } catch (Exception e) {
                release();
                call.reject("Couldn't play that sound", e);
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(this::release);
        call.resolve();
    }

    private void release() {
        main.removeCallbacks(stopper);
        if (player != null) player.release();
        player = null;
    }

    @Override
    protected void handleOnPause() {
        release();
    }

    @Override
    protected void handleOnDestroy() {
        release();
    }

    /** Android's own sound picker, for sounds already on the phone. */
    @PluginMethod
    public void pick(PluginCall call) {
        boolean ringtone = "ringtone".equals(call.getString("kind"));
        String current = call.getString("current");
        Intent i = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER)
            .putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, ringtone ? RingtoneManager.TYPE_RINGTONE : RingtoneManager.TYPE_NOTIFICATION)
            .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
            .putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, false)
            .putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, current == null ? null : Uri.parse(current));
        try {
            startActivityForResult(call, i, "picked");
        } catch (ActivityNotFoundException e) {
            call.reject("This phone has no sound picker");
        }
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        Uri uri = result.getResultCode() == Activity.RESULT_OK && data != null ? data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI) : null;
        JSObject o = new JSObject();
        if (uri != null) {
            if (!Sounds.canOpen(getContext(), uri)) {
                call.reject("Android doesn't let this app use that sound. Please pick another one.");
                return;
            }
            Ringtone r = RingtoneManager.getRingtone(getContext(), uri);
            o.put("uri", uri.toString());
            o.put("name", r != null ? r.getTitle(getContext()) : null);
        }
        call.resolve(o);
    }
}
