package kr.jejucj.monglepet;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.os.Handler;
import android.os.Looper;
import android.service.wallpaper.WallpaperService;
import android.view.MotionEvent;
import android.view.SurfaceHolder;
import java.io.File;
import java.util.Calendar;

/**
 * 몽글펫 배경화면: 바탕화면(과 고르면 잠금화면)에서만 우리 아이가 천천히 걸어 다닌다.
 * 다른 앱 위에는 뜨지 않는다. 배경은 고른 사진이나 시간에 맞는 하늘색.
 * 아이를 톡 누르면 반가워하고 하트가 나온다.
 */
public class PetWallpaper extends WallpaperService {
    @Override public Engine onCreateEngine() { return new PetEngine(); }

    class PetEngine extends Engine {
        private final Handler h = new Handler(Looper.getMainLooper());
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        private Bitmap[] walk = new Bitmap[0];
        private Bitmap idle, sit, sleep, happy, bg;
        private long spritesT = -1, bgT = -1, restUntil = 0, nextRest = 0, happyUntil = 0, lastCheck = 0;
        private boolean visible = false;
        private int w = 1, ht = 1, frame = 0, dir = 1;
        private float x = -1, offset = 0;
        private final float[][] hearts = new float[8][4];

        PetEngine() { setTouchEventsEnabled(true); }

        @Override public void onVisibilityChanged(boolean v) { visible = v; h.removeCallbacks(step); if (v) { reload(); h.post(step); } }
        @Override public void onSurfaceChanged(SurfaceHolder s, int f, int width, int height) { w = width; ht = height; if (x < 0) x = w * 0.3f; draw(); }
        @Override public void onSurfaceDestroyed(SurfaceHolder s) { visible = false; h.removeCallbacks(step); }
        @Override public void onDestroy() { h.removeCallbacks(step); super.onDestroy(); }
        @Override public void onOffsetsChanged(float xo, float yo, float xs, float ys, int xp, int yp) { offset = xo; }

        private void reload() {
            long st = Store.prefs(PetWallpaper.this).getLong("sprites_t", 0);
            if (st != spritesT) {
                spritesT = st;
                int n = Store.frames(PetWallpaper.this, "walk");
                Bitmap[] a = new Bitmap[n]; int ok = 0;
                for (int i = 0; i < n; i++) { a[i] = Store.sprite(PetWallpaper.this, "walk" + i); if (a[i] != null) ok++; }
                walk = ok == n ? a : new Bitmap[0];
                idle = Store.sprite(PetWallpaper.this, "idle"); sit = Store.sprite(PetWallpaper.this, "sit");
                sleep = Store.sprite(PetWallpaper.this, "sleep"); happy = Store.sprite(PetWallpaper.this, "happy");
            }
            long bt = Store.prefs(PetWallpaper.this).getLong("wall_t", 0);
            if (bt != bgT) {
                bgT = bt;
                File f = new File(getFilesDir(), "wall.jpg");
                bg = f.exists() ? BitmapFactory.decodeFile(f.getAbsolutePath()) : null;
            }
        }

        @Override
        public void onTouchEvent(MotionEvent e) {
            if (e.getAction() != MotionEvent.ACTION_UP) return;
            float size = petSize(), py = groundY() - size;
            if (e.getX() > x - size * 0.1f && e.getX() < x + size * 1.1f && e.getY() > py && e.getY() < py + size * 1.1f) {
                happyUntil = System.currentTimeMillis() + 1800; restUntil = happyUntil;
                for (float[] hh : hearts) { hh[0] = x + size * (0.3f + (float) Math.random() * 0.4f); hh[1] = py + size * 0.2f; hh[2] = (float) (Math.random() - 0.5) * 3; hh[3] = 1; }
                draw();
            }
        }

        private float petSize() { return Math.min(w, ht) * 0.3f; }
        private float groundY() { return ht * 0.8f; }

        private final Runnable step = new Runnable() {
            @Override public void run() {
                if (!visible) return;
                long now = System.currentTimeMillis();
                if (now - lastCheck > 5000) { lastCheck = now; reload(); }
                boolean night = Store.night();
                if (!night && now > happyUntil) {
                    if (now > nextRest && restUntil < now) { restUntil = now + 3000 + (long) (Math.random() * 5000); nextRest = restUntil + 6000 + (long) (Math.random() * 10000); }
                    if (now >= restUntil && walk.length > 0) {
                        frame = (frame + 1) % walk.length;
                        float size = petSize();
                        x += dir * size * 0.03f;
                        if (x < 0) { x = 0; dir = 1; }
                        if (x > w - size) { x = w - size; dir = -1; }
                        if (Math.random() < 0.004) dir = -dir;
                    }
                }
                draw();
                h.postDelayed(this, night ? 1000 : 150);
            }
        };

        private void drawBackground(Canvas c) {
            if (bg != null) { // centre-crop the chosen photo, sliding a little with the home screen pages
                float s = Math.max((float) w / bg.getWidth(), (float) ht / bg.getHeight());
                float bw = bg.getWidth() * s, bh = bg.getHeight() * s;
                float left = -(bw - w) * offset, top = -(bh - ht) / 2;
                c.drawBitmap(bg, null, new RectF(left, top, left + bw, top + bh), paint);
                return;
            }
            int hr = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
            int top, bottom;
            if (hr >= 7 && hr < 17) { top = 0xFFBFE6FF; bottom = 0xFFFFF1E6; }
            else if (hr >= 17 && hr < 20) { top = 0xFFFFB38A; bottom = 0xFFFFE3C9; }
            else { top = 0xFF1E2246; bottom = 0xFF4A3F6B; }
            Paint g = new Paint();
            g.setShader(new LinearGradient(0, 0, 0, ht, top, bottom, Shader.TileMode.CLAMP));
            c.drawRect(0, 0, w, ht, g);
            Paint grass = new Paint(Paint.ANTI_ALIAS_FLAG);
            grass.setColor(hr >= 7 && hr < 20 ? 0xFFA8DC8F : 0xFF3E5A4A);
            c.drawOval(new RectF(-w * 0.3f, groundY() - ht * 0.02f, w * 1.3f, ht * 1.3f), grass);
            if (hr < 7 || hr >= 20) { // stars and moon
                Paint st = new Paint(Paint.ANTI_ALIAS_FLAG); st.setColor(0xCCFFFFFF);
                for (int i = 0; i < 40; i++) c.drawCircle((i * 97 % 1000) / 1000f * w, (i * 61 % 1000) / 1000f * ht * 0.55f, 2 + (i % 3), st);
                st.setColor(0xFFFFF2C4); c.drawCircle(w * 0.78f, ht * 0.14f, Math.min(w, ht) * 0.06f, st);
            }
        }

        private void draw() {
            SurfaceHolder sh = getSurfaceHolder();
            Canvas c = null;
            try {
                c = sh.lockCanvas();
                if (c == null) return;
                drawBackground(c);
                long now = System.currentTimeMillis();
                Bitmap b;
                boolean moving = false;
                if (Store.night()) b = sleep != null ? sleep : idle;
                else if (now < happyUntil) b = happy != null ? happy : idle;
                else if (now < restUntil || walk.length == 0) b = (restUntil - now) % 4000 < 2000 && sit != null ? sit : idle;
                else { b = walk[frame]; moving = true; }
                float size = petSize(), py = groundY() - size;
                Paint sh2 = new Paint(Paint.ANTI_ALIAS_FLAG); sh2.setColor(0x33000000);
                c.drawOval(new RectF(x + size * 0.18f, groundY() - size * 0.06f, x + size * 0.82f, groundY() + size * 0.04f), sh2);
                if (b != null) {
                    Matrix m = new Matrix();
                    float sc = size / b.getWidth();
                    boolean flip = moving ? dir < 0 : false;
                    m.postScale(flip ? -sc : sc, sc);
                    m.postTranslate(flip ? x + size : x, py);
                    c.drawBitmap(b, m, paint);
                }
                Paint hp = new Paint(Paint.ANTI_ALIAS_FLAG); hp.setTextSize(size * 0.16f);
                for (float[] hh : hearts) {
                    if (hh[3] <= 0) continue;
                    hh[1] -= size * 0.02f; hh[0] += hh[2]; hh[3] -= 0.04f;
                    hp.setAlpha((int) (255 * Math.max(0, hh[3]))); hp.setColor(0xFFFF6F8A); hp.setAlpha((int) (255 * Math.max(0, hh[3])));
                    c.drawText("♥", hh[0], hh[1], hp);
                }
            } catch (Exception e) {
            } finally {
                if (c != null) try { sh.unlockCanvasAndPost(c); } catch (Exception e) { }
            }
        }
    }
}
