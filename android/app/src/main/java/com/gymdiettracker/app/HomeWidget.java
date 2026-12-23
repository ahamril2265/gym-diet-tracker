package com.gymdiettracker.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Home screen widget: the next workout, and the calories and protein left today. The web app hands over the data
 * (src/lib/widget.ts) when something changes; at midnight an alarm that never wakes the phone redraws it for the new day.
 */
public class HomeWidget extends AppWidgetProvider {

    private static final String PREFS = "home_widget";
    private static final String KEY = "data";
    private static final String ACTION_NEW_DAY = "com.gymdiettracker.app.WIDGET_NEW_DAY";

    @Override
    public void onReceive(Context c, Intent intent) {
        super.onReceive(c, intent);
        String action = intent.getAction();
        // A new day, or the clock or time zone was changed.
        if (ACTION_NEW_DAY.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) renderAll(c);
    }

    /** Added to the home screen, or the phone restarted. */
    @Override
    public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
        renderAll(c);
    }

    @Override
    public void onDisabled(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am != null) am.cancel(newDay(c));
    }

    static void save(Context c, String data) {
        SharedPreferences.Editor e = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        if (data == null) e.remove(KEY);
        else e.putString(KEY, data);
        e.apply();
    }

    static void renderAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m == null) return; // No widgets on this device.
        ComponentName me = new ComponentName(c, HomeWidget.class);
        if (m.getAppWidgetIds(me).length == 0) return;
        m.updateAppWidget(me, render(c));

        AlarmManager am = c.getSystemService(AlarmManager.class);
        long midnight = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        // RTC without WAKEUP: if the phone is asleep, this waits until it's next used.
        if (am != null) am.setWindow(AlarmManager.RTC, midnight + 1000, 10 * 60_000L, newDay(c));
    }

    private static PendingIntent newDay(Context c) {
        Intent i = new Intent(c, HomeWidget.class).setAction(ACTION_NEW_DAY);
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static RemoteViews render(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.home_widget);
        String saved = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null);
        try {
            if (saved != null) {
                fill(c, v, new JSONObject(saved));
                return v;
            }
        } catch (JSONException | IllegalArgumentException e) {
            Log.w("HomeWidget", "Unreadable widget data", e);
        }
        v.setTextViewText(R.id.widget_label, c.getString(R.string.app_name));
        v.setTextViewText(R.id.widget_title, c.getString(R.string.widget_empty));
        v.setViewVisibility(R.id.widget_food, View.GONE);
        v.setOnClickPendingIntent(R.id.widget_root, WorkoutClock.openApp(c, "/", 10));
        return v;
    }

    private static void fill(Context c, RemoteViews v, JSONObject d) throws JSONException {
        LocalDate now = LocalDate.now();
        boolean sameDay = now.toString().equals(d.getString("date"));

        String route = "/";
        String label;
        String title;
        if (!d.isNull("active")) {
            JSONObject a = d.getJSONObject("active");
            label = c.getString(R.string.widget_in_progress);
            title = a.getString("title");
            route = "/workout/" + a.getString("id");
        } else {
            // Weekdays as in JavaScript: 0 = Sunday.
            JSONObject t = sameDay ? d.getJSONObject("today") : d.getJSONArray("later").getJSONObject(now.getDayOfWeek().getValue() % 7);
            label = t.getString("label");
            title = t.getString("title");
        }
        v.setTextViewText(R.id.widget_label, label);
        v.setTextViewText(R.id.widget_title, title);
        v.setContentDescription(R.id.widget_workout, label + ": " + title);

        JSONObject target = d.getJSONObject("target");
        JSONObject eaten = d.getJSONObject("eaten");
        NumberFormat nf = NumberFormat.getIntegerInstance(new Locale("en", "IN"));

        int kcalTarget = target.getInt("kcal");
        int kcal = sameDay ? eaten.getInt("kcal") : 0;
        int kcalLeft = kcalTarget - kcal;
        String kcalText = nf.format(Math.abs(kcalLeft));
        String kcalCaption = c.getString(kcalLeft < 0 ? R.string.widget_kcal_over : R.string.widget_kcal_left);
        v.setTextViewText(R.id.widget_kcal, kcalText);
        v.setTextViewText(R.id.widget_kcal_caption, kcalCaption);
        v.setProgressBar(R.id.widget_kcal_bar, Math.max(1, kcalTarget), Math.min(kcal, kcalTarget), false);

        int proteinTarget = target.getInt("protein");
        int protein = sameDay ? eaten.getInt("protein") : 0;
        int proteinLeft = proteinTarget - protein;
        String proteinText = nf.format(proteinLeft > 0 ? proteinLeft : protein) + " g";
        String proteinCaption = c.getString(proteinLeft > 0 ? R.string.widget_protein_left : R.string.widget_protein_done);
        v.setTextViewText(R.id.widget_protein, proteinText);
        v.setTextViewText(R.id.widget_protein_caption, proteinCaption);
        v.setProgressBar(R.id.widget_protein_bar, Math.max(1, proteinTarget), Math.min(protein, proteinTarget), false);
        v.setContentDescription(R.id.widget_food, kcalText + " " + kcalCaption + ", " + proteinText + " " + proteinCaption);
        v.setViewVisibility(R.id.widget_food, View.VISIBLE);

        JSONObject light = d.getJSONObject("light");
        JSONObject dark = d.getJSONObject("dark");
        color(c, v, R.id.widget_bg, "setColorFilter", "bg", light, dark);
        for (int id : new int[] { R.id.widget_title, R.id.widget_kcal, R.id.widget_protein }) color(c, v, id, "setTextColor", "fg", light, dark);
        for (int id : new int[] { R.id.widget_kcal_caption, R.id.widget_protein_caption }) color(c, v, id, "setTextColor", "muted", light, dark);
        color(c, v, R.id.widget_label, "setTextColor", "accent", light, dark);
        bar(v, R.id.widget_kcal_bar, "accent", light, dark);
        bar(v, R.id.widget_protein_bar, "protein", light, dark);

        v.setOnClickPendingIntent(R.id.widget_root, WorkoutClock.openApp(c, route, 10));
        v.setOnClickPendingIntent(R.id.widget_food, WorkoutClock.openApp(c, "/eat", 11));
    }

    /** Android 12+ switches between the light and dark colour by itself; before, it's picked when drawing. */
    private static void color(Context c, RemoteViews v, int id, String method, String key, JSONObject light, JSONObject dark) throws JSONException {
        int l = Color.parseColor(light.getString(key));
        int n = Color.parseColor(dark.getString(key));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            v.setColorInt(id, method, l, n);
        } else {
            int mode = c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
            v.setInt(id, method, mode == Configuration.UI_MODE_NIGHT_YES ? n : l);
        }
    }

    /** Before Android 12 bars can't be recoloured, so they keep the layout's Ember colours. */
    private static void bar(RemoteViews v, int id, String key, JSONObject light, JSONObject dark) throws JSONException {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
        v.setColorStateList(id, "setProgressTintList", tint(light, key), tint(dark, key));
        v.setColorStateList(id, "setProgressBackgroundTintList", tint(light, "track"), tint(dark, "track"));
    }

    private static ColorStateList tint(JSONObject colors, String key) throws JSONException {
        return ColorStateList.valueOf(Color.parseColor(colors.getString(key)));
    }
}
