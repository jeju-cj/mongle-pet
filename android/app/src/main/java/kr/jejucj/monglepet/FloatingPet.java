package kr.jejucj.monglepet;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.WindowManager;
import android.widget.ImageView;

/**
 * 홈 화면 위를 천천히 걸어 다니는 펫. 걷기 그림 8장을 돌려 보여 주며 진짜 걷는 것처럼 움직이고,
 * 가끔 멈춰 앉거나 두리번거리고, 밤에는 잔다. 톡 누르면 앱이 열리고, 끌어서 옮길 수 있다.
 */
public class FloatingPet extends Service {
    private WindowManager wm;
    private ImageView view;
    private WindowManager.LayoutParams lp;
    private final Handler h = new Handler(Looper.getMainLooper());
    private Bitmap[] walk = new Bitmap[0];
    private Bitmap idle, sit, sleep, happy;
    private int frame = 0, dir = 1, screenW, size;
    private float x;
    private long restUntil = 0, nextRest = 0;
    private boolean dragging = false;

    @Override public IBinder onBind(Intent i) { return null; }

    static boolean running = false;
    static boolean stoppedByUser = false;
    /** 앱 화면이 앞에 있으면 true: 그동안 화면 위 펫은 숨는다. */
    static volatile boolean appInFront = false;
    private static FloatingPet self;

    /** 앱이 앞으로 오거나 뒤로 갈 때 MainActivity가 부른다. */
    static void setAppInFront(boolean front) {
        appInFront = front;
        FloatingPet s = self;
        if (s != null) s.h.post(s::applyVisibility);
    }
    private void applyVisibility() {
        if (view == null) return;
        view.setVisibility(hidden() ? android.view.View.GONE : android.view.View.VISIBLE);
    }

    // ---- show only on the home screen: look up which app is in front (needs Usage Access) ----
    private String fgPkg = null, homePkg = null;
    private long lastQuery = 0, homeCheck = 0;
    private boolean hidden() {
        if (appInFront) return true;
        if (!"home".equals(Store.prefs(this).getString("overlay_mode", "all"))) return false;
        if (!Store.usageAccess(this)) return false; // not allowed yet: behave like before rather than vanish
        long now = System.currentTimeMillis();
        if (homePkg == null || now - homeCheck > 60_000) {
            homeCheck = now;
            try {
                android.content.pm.ResolveInfo ri = getPackageManager().resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), android.content.pm.PackageManager.MATCH_DEFAULT_ONLY);
                homePkg = ri != null && ri.activityInfo != null ? ri.activityInfo.packageName : null;
            } catch (Exception e) { homePkg = null; }
        }
        try {
            android.app.usage.UsageStatsManager um = (android.app.usage.UsageStatsManager) getSystemService(USAGE_STATS_SERVICE);
            long from = lastQuery == 0 ? now - 60 * 60_000 : lastQuery - 2000;
            android.app.usage.UsageEvents ev = um.queryEvents(from, now);
            android.app.usage.UsageEvents.Event e = new android.app.usage.UsageEvents.Event();
            while (ev.hasNextEvent()) {
                ev.getNextEvent(e);
                if (e.getEventType() == android.app.usage.UsageEvents.Event.MOVE_TO_FOREGROUND) fgPkg = e.getPackageName();
            }
            lastQuery = now;
        } catch (Exception ex) { return false; }
        if (fgPkg == null || homePkg == null) return false;
        return !fgPkg.equals(homePkg);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        stoppedByUser = false;
        if (view != null) { loadSprites(); applyVisibility(); return START_STICKY; }
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel("float", "화면 위 펫", NotificationManager.IMPORTANCE_MIN));
        PendingIntent open = PendingIntent.getActivity(this, 20, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "float") : new Notification.Builder(this);
        Notification n = b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle("화면 위에서 놀고 있어요").setContentText("눌러서 몽글펫 열기").setContentIntent(open).build();
        try {
            if (Build.VERSION.SDK_INT >= 34) startForeground(2, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(2, n);
        } catch (Exception e) { stopSelf(); return START_NOT_STICKY; }
        self = this;
        show();
        running = true;
        return START_STICKY;
    }

    private void loadSprites() {
        int n = Store.frames(this, "walk");
        Bitmap[] w = new Bitmap[n];
        int ok = 0;
        for (int i = 0; i < n; i++) { w[i] = Store.sprite(this, "walk" + i); if (w[i] != null) ok++; }
        walk = ok == n ? w : new Bitmap[0];
        idle = Store.sprite(this, "idle"); sit = Store.sprite(this, "sit"); sleep = Store.sprite(this, "sleep"); happy = Store.sprite(this, "happy");
    }

    @SuppressLint("ClickableViewAccessibility")
    private void show() {
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        DisplayMetrics dm = getResources().getDisplayMetrics();
        screenW = dm.widthPixels;
        size = (int) (96 * dm.density);
        loadSprites();
        view = new ImageView(this);
        if (idle != null) view.setImageBitmap(idle); else view.setImageResource(R.mipmap.ic_launcher);
        int type = Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE;
        lp = new WindowManager.LayoutParams(size, size, type,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS, PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        x = screenW * 0.3f;
        lp.x = (int) x; lp.y = (int) (dm.heightPixels * 0.72f);
        view.setOnTouchListener(new android.view.View.OnTouchListener() {
            float sx, sy; int lx, ly; long downT;
            @Override public boolean onTouch(android.view.View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN: sx = e.getRawX(); sy = e.getRawY(); lx = lp.x; ly = lp.y; downT = System.currentTimeMillis(); dragging = false; return true;
                    case MotionEvent.ACTION_MOVE:
                        if (Math.abs(e.getRawX() - sx) + Math.abs(e.getRawY() - sy) > 20) dragging = true;
                        if (dragging) { lp.x = (int) (lx + e.getRawX() - sx); lp.y = (int) (ly + e.getRawY() - sy); x = lp.x; try { wm.updateViewLayout(view, lp); } catch (Exception ex) { } }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!dragging && System.currentTimeMillis() - downT < 400) {
                            if (happy != null) view.setImageBitmap(happy);
                            restUntil = System.currentTimeMillis() + 1500;
                            Intent i = new Intent(FloatingPet.this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            h.postDelayed(() -> startActivity(i), 600);
                        }
                        dragging = false; return true;
                }
                return false;
            }
        });
        try { wm.addView(view, lp); } catch (Exception e) { stopSelf(); return; }
        applyVisibility();
        nextRest = System.currentTimeMillis() + 8000;
        h.post(step);
    }

    /** 한 걸음: 6분의 1초마다 그림을 넘기고 조금씩 옆으로 간다. */
    private final Runnable step = new Runnable() {
        @Override public void run() {
            if (view == null) return;
            if (hidden()) { if (view.getVisibility() != android.view.View.GONE) view.setVisibility(android.view.View.GONE); h.postDelayed(this, 500); return; }
            if (view.getVisibility() != android.view.View.VISIBLE) view.setVisibility(android.view.View.VISIBLE);
            long now = System.currentTimeMillis();
            if (!dragging) {
                if (Store.asleep(FloatingPet.this)) { if (sleep != null) view.setImageBitmap(sleep); view.setScaleX(1); h.postDelayed(this, 2000); return; }
                if (now > nextRest && restUntil < now) { restUntil = now + 3000 + (long) (Math.random() * 5000); nextRest = restUntil + 6000 + (long) (Math.random() * 10000); }
                if (now < restUntil) {
                    Bitmap b = (restUntil - now) % 4000 < 2000 && sit != null ? sit : idle;
                    if (b != null) view.setImageBitmap(b);
                } else if (walk.length > 0) {
                    frame = (frame + 1) % walk.length;
                    view.setImageBitmap(walk[frame]);
                    x += dir * size * 0.022f; // slow, steady steps
                    if (x < 0) { x = 0; dir = 1; }
                    if (x > screenW - size) { x = screenW - size; dir = -1; }
                    if (Math.random() < 0.004) dir = -dir;
                    view.setScaleX(dir > 0 ? 1 : -1); // sprites face right
                    lp.x = (int) x;
                    try { wm.updateViewLayout(view, lp); } catch (Exception e) { }
                }
            }
            h.postDelayed(this, 220);
        }
    };

    /** 최근 앱 목록에서 몽글펫을 밀어 지워도 화면 위 펫은 남는다: 잠깐 뒤 다시 띄운다. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        appInFront = false;
        if (view != null) view.setVisibility(android.view.View.VISIBLE);
        scheduleRestart(this, 1500);
        super.onTaskRemoved(rootIntent);
    }

    static void scheduleRestart(android.content.Context c, long ms) {
        if (!Store.prefs(c).getBoolean("overlay_on", false)) return;
        try {
            android.app.AlarmManager am = (android.app.AlarmManager) c.getSystemService(ALARM_SERVICE);
            Intent i = new Intent(c, FloatingPet.class);
            PendingIntent pi = Build.VERSION.SDK_INT >= 26
                ? PendingIntent.getForegroundService(c, 21, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)
                : PendingIntent.getService(c, 21, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            am.set(android.app.AlarmManager.RTC, System.currentTimeMillis() + ms, pi);
        } catch (Exception e) { }
    }

    /** 켜 두었는데 꺼져 있으면 다시 띄운다 (앱 열 때, 폰 켤 때). */
    static void ensure(android.content.Context c) {
        if (running || !Store.prefs(c).getBoolean("overlay_on", false)) return;
        if (Build.VERSION.SDK_INT >= 23 && !android.provider.Settings.canDrawOverlays(c)) return;
        try { Intent i = new Intent(c, FloatingPet.class); if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i); } catch (Exception e) { }
    }

    @Override
    public void onDestroy() {
        running = false;
        self = null;
        if (!stoppedByUser) scheduleRestart(this, 3000);
        h.removeCallbacksAndMessages(null);
        if (view != null) { try { wm.removeView(view); } catch (Exception e) { } view = null; }
        super.onDestroy();
    }
}
