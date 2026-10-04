package com.gymdiettracker.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Notification buttons (+15 s, Skip rest) and the rest-over alarm. Works with the app closed. */
public class WorkoutClockReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        switch (action) {
            case WorkoutClock.ACTION_ADD:
                WorkoutClock.addRest(context);
                break;
            case WorkoutClock.ACTION_SKIP:
                WorkoutClock.skipRest(context);
                break;
            case WorkoutClock.ACTION_DONE:
                WorkoutClock.restDone(context);
                break;
            default:
                break;
        }
    }
}
