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
import android.os.Bundle;
import android.widget.RemoteViews;

import java.util.ArrayList;
import java.util.Random;

/**
 * 바탕화면에만 사는 펫. 위젯 크기는 가로·세로 모두 늘리고 줄일 수 있고,
 * 우리 아이는 그 안을 사방으로 천천히 걸어 다니다가 중간중간 앉아서 쉰다.
 * 위젯이라 다른 앱이나 최근 앱 목록 위에는 절대 나오지 않는다.
 *
 * 그림은 펫 한 장 크기로만 만들어 두고(걷기 8장 + 앉기·서기·기분 좋음, 좌우 뒤집은 것까지),
 * 장면마다 그 그림의 위치(여백)만 바꿔 넘긴다. 같은 그림은 한 번만 보내지므로 위젯이 가볍다.
 */
public class WalkWidget extends AppWidgetProvider {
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

    /** 사용자가 위젯 크기를 바꾸면 새 크기에 맞춰 다시 그린다. */
    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { draw(c, m, id); }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, WalkWidget.class))) draw(c, m, id);
    }

    static void draw(Context c, AppWidgetManager m, int id) {
        float dens = c.getResources().getDisplayMetrics().density;
        Bundle o = m.getAppWidgetOptions(id);
        int wDp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250), hDp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 60);
        if (wDp <= 0) wDp = 250;
        if (hDp <= 0) hDp = 60;
        int wPx = Math.round(wDp * dens), hPx = Math.round(hDp * dens);
        // the pet fills a one-row widget's height; in a big widget it stays small enough to roam
        int pet = Math.round(Math.max(44 * dens, Math.min(Math.min(hPx * 0.88f, 110 * dens), Math.min(wPx, hPx) * 0.4f)));
        if (hPx < 130 * dens) pet = Math.round(Math.min(hPx * 0.88f, 110 * dens));
        int sh = Math.round(pet * 0.1f); // room under the paws for the shadow
        int maxX = Math.max(0, wPx - pet), maxY = Math.max(0, hPx - pet - sh);

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.walk_widget);
        v.removeAllViews(R.id.flip);
        int n = Store.frames(c, "walk");
        Bitmap[] walkR = new Bitmap[Math.max(n, 1)], walkL = new Bitmap[Math.max(n, 1)];
        boolean ok = n > 0;
        for (int i = 0; i < n; i++) {
            Bitmap b = Store.sprite(c, "walk" + i);
            if (b == null) { ok = false; break; }
            walkR[i] = piece(b, pet, sh, false); walkL[i] = piece(b, pet, sh, true);
        }
        Bitmap sitB = Store.sprite(c, "sit"), idleB = Store.sprite(c, "idle"), sleepB = Store.sprite(c, "sleep"), happyB = Store.sprite(c, "happy");
        Bitmap sitR = piece(sitB != null ? sitB : idleB, pet, sh, false), sitL = piece(sitB != null ? sitB : idleB, pet, sh, true);
        Bitmap idle = piece(idleB, pet, sh, false), happy = piece(happyB != null ? happyB : idleB, pet, sh, false);
        boolean asleep = Store.asleep(c);
        Random r = new Random();
        if (asleep && sleepB != null) {
            add(c, v, piece(sleepB, pet, sh, false), r.nextInt(maxX + 1), maxY);
        } else if (!ok) {
            add(c, v, idle, maxX / 2, maxY);
        } else {
            // a slow wander: rest a while, walk to another spot, rest again. The loop ends where it began, so it never jumps.
            ArrayList<float[]> spots = new ArrayList<>();
            float sx = r.nextFloat() * maxX, sy = r.nextFloat() * maxY;
            spots.add(new float[]{sx, sy});
            int stops = 4 + r.nextInt(2);
            for (int k = 1; k < stops; k++) {
                float[] last = spots.get(spots.size() - 1);
                float nx, ny; int tries = 0;
                do { nx = r.nextFloat() * maxX; ny = r.nextFloat() * maxY; tries++; }
                while (tries < 12 && Math.hypot(nx - last[0], ny - last[1]) < Math.max(maxX, maxY) * 0.35f);
                spots.add(new float[]{nx, ny});
            }
            spots.add(new float[]{sx, sy});
            float step = pet * 0.055f; // a calm pace: about a fifth of the pet's length a second
            int frames = 0, wi = 0;
            for (int k = 0; k + 1 < spots.size() && frames < 220; k++) {
                float[] a = spots.get(k), b = spots.get(k + 1);
                float dx = b[0] - a[0], dy = b[1] - a[1];
                boolean left = dx < 0;
                // rest first: mostly sitting, sometimes standing or looking happy, 2 to 4 seconds
                int rest = 8 + r.nextInt(8);
                Bitmap restB = r.nextInt(4) == 0 ? (r.nextBoolean() ? idle : happy) : (left ? sitL : sitR);
                for (int q = 0; q < rest; q++, frames++) add(c, v, restB, Math.round(a[0]), Math.round(a[1]));
                int steps = Math.max(1, Math.round((float) Math.hypot(dx, dy) / step));
                for (int s = 1; s <= steps; s++, frames++, wi++) {
                    float t = s / (float) steps;
                    add(c, v, left ? walkL[wi % n] : walkR[wi % n], Math.round(a[0] + dx * t), Math.round(a[1] + dy * t));
                }
            }
        }
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.flip, PendingIntent.getActivity(c, 30, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        try { m.updateAppWidget(id, v); } catch (Exception e) { }
        Store.prefs(c).edit().putBoolean("walk_asleep", asleep).apply();
        scheduleChange(c);
    }

    /** one scene: the pet picture placed at (x, y) inside the widget, by giving its frame a margin */
    private static void add(Context c, RemoteViews flip, Bitmap b, int x, int y) {
        RemoteViews f = new RemoteViews(c.getPackageName(), R.layout.walk_frame);
        if (b != null) f.setImageViewBitmap(R.id.frame, b);
        f.setViewPadding(R.id.frame, x, y, 0, 0);
        flip.addView(R.id.flip, f);
    }

    /** the pet at its final size, with a soft shadow under the paws, facing right or left */
    private static Bitmap piece(Bitmap pet, int size, int sh, boolean faceLeft) {
        Bitmap out = Bitmap.createBitmap(size, size + sh, Bitmap.Config.ARGB_8888);
        out.setDensity(android.util.DisplayMetrics.DENSITY_DEVICE_STABLE); // shown pixel for pixel, no rescaling
        if (pet == null) return out;
        Canvas cv = new Canvas(out);
        Paint shp = new Paint(Paint.ANTI_ALIAS_FLAG); shp.setColor(0x2a000000);
        cv.drawOval(new RectF(size * 0.22f, size - sh * 0.6f, size * 0.78f, size + sh * 0.7f), shp);
        Matrix mx = new Matrix();
        float sc = size / (float) pet.getWidth();
        mx.postScale(faceLeft ? -sc : sc, sc);
        mx.postTranslate(faceLeft ? size : 0, 0);
        cv.drawBitmap(pet, mx, new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG));
        return out;
    }
}
