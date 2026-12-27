package kr.jejucj.monglepet;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RectF;
import android.widget.RemoteViews;

/**
 * 바탕화면에만 사는 펫: 가로로 긴 위젯 안을 우리 아이가 천천히 걸어 갔다가 돌아온다.
 * 위젯이라 다른 앱이나 최근 앱 목록 위에는 절대 나오지 않는다.
 * 그림을 미리 여러 장 만들어 두고 위젯이 차례로 넘겨 보여 준다.
 */
public class WalkWidget extends AppWidgetProvider {
    static final int W = 400, H = 110, STEPS = 10;

    static final String WAKE = "kr.jejucj.monglepet.SLEEP_CHANGE";

    @Override
    public void onReceive(Context c, Intent i) {
        if (WAKE.equals(i.getAction())) { refresh(c); PetWidget.refresh(c); return; }
        super.onReceive(c, i);
    }

    /** 자는 시간이 시작되거나 끝날 때 위젯을 다시 그리도록 알람을 맞춘다. */
    static void scheduleChange(Context c) {
        android.app.AlarmManager am = (android.app.AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 31, new Intent(c, WalkWidget.class).setAction(WAKE), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        try { am.set(android.app.AlarmManager.RTC, Store.nextSleepChange(), pi); } catch (Exception e) { }
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) draw(c, m, id); }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, WalkWidget.class))) draw(c, m, id);
    }

    static void draw(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.walk_widget);
        v.removeAllViews(R.id.flip);
        int n = Store.frames(c, "walk");
        Bitmap[] walk = new Bitmap[n];
        boolean ok = n > 0;
        for (int i = 0; i < n; i++) { walk[i] = Store.sprite(c, "walk" + i); if (walk[i] == null) ok = false; }
        Bitmap sit = Store.sprite(c, "sit"), sleep = Store.sprite(c, "sleep"), idle = Store.sprite(c, "idle");
        boolean asleep = Store.asleep(c);
        if (asleep && sleep != null) {
            add(c, v, frame(sleep, 0.42f, false));
        } else if (!ok) {
            add(c, v, frame(idle, 0.42f, false));
        } else {
            // right, sit, left, sit
            for (int s = 0; s <= STEPS; s++) add(c, v, frame(walk[s % n], s / (float) STEPS, false));
            for (int k = 0; k < 5; k++) add(c, v, frame(sit != null ? sit : idle, 1f, false));
            for (int s = STEPS; s >= 0; s--) add(c, v, frame(walk[s % n], s / (float) STEPS, true));
            for (int k = 0; k < 5; k++) add(c, v, frame(sit != null ? sit : idle, 0f, true));
        }
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.flip, PendingIntent.getActivity(c, 30, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        try { m.updateAppWidget(id, v); } catch (Exception e) { }
        Store.prefs(c).edit().putBoolean("walk_asleep", asleep).apply();
        scheduleChange(c);
    }

    private static void add(Context c, RemoteViews flip, Bitmap b) {
        RemoteViews f = new RemoteViews(c.getPackageName(), R.layout.walk_frame);
        if (b != null) f.setImageViewBitmap(R.id.frame, b);
        flip.addView(R.id.flip, f);
    }

    /** one picture of the strip: the pet at position t (0 = left, 1 = right) */
    private static Bitmap frame(Bitmap pet, float t, boolean faceLeft) {
        Bitmap out = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
        if (pet == null) return out;
        Canvas cv = new Canvas(out);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        float size = H;
        float x = t * (W - size);
        Paint sh = new Paint(Paint.ANTI_ALIAS_FLAG); sh.setColor(0x30000000);
        cv.drawOval(new RectF(x + size * 0.2f, H - size * 0.1f, x + size * 0.8f, H - size * 0.02f), sh);
        Matrix mx = new Matrix();
        float sc = size / pet.getWidth();
        mx.postScale(faceLeft ? -sc : sc, sc);
        mx.postTranslate(faceLeft ? x + size : x, 0);
        cv.drawBitmap(pet, mx, p);
        return out;
    }
}
