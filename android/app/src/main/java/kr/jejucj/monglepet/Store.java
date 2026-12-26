package kr.jejucj.monglepet;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import java.io.File;
import java.io.FileOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/** 웹 게임이 넘겨준 펫 상태와 그림(위젯·떠다니는 펫용)을 폰에 보관한다. */
final class Store {
    private Store() { }
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("pet", Context.MODE_PRIVATE); }

    static JSONObject state(Context c) {
        try { return new JSONObject(prefs(c).getString("state", "{}")); } catch (Exception e) { return new JSONObject(); }
    }
    static void saveState(Context c, String json) { prefs(c).edit().putString("state", json).apply(); }

    /** 위젯에서 누른 밥·쓰담을 앱을 열 때 게임에 전한다. */
    static void addPending(Context c, String kind) {
        try {
            JSONArray a = new JSONArray(prefs(c).getString("pending", "[]"));
            if (a.length() < 10) a.put(kind);
            prefs(c).edit().putString("pending", a.toString()).apply();
        } catch (Exception e) { }
    }
    static JSONArray takePending(Context c) {
        try {
            JSONArray a = new JSONArray(prefs(c).getString("pending", "[]"));
            prefs(c).edit().putString("pending", "[]").apply();
            return a;
        } catch (Exception e) { return new JSONArray(); }
    }

    static void saveSprites(Context c, String json) {
        try {
            JSONObject o = new JSONObject(json);
            File dir = new File(c.getFilesDir(), "sprites");
            dir.mkdirs();
            JSONArray names = o.names();
            if (names == null) return;
            for (int i = 0; i < names.length(); i++) {
                String k = names.getString(i);
                Object v = o.get(k);
                if (v instanceof JSONArray) {
                    JSONArray arr = (JSONArray) v;
                    for (int j = 0; j < arr.length(); j++) write(dir, k + j, arr.getString(j));
                    prefs(c).edit().putInt("frames_" + k, arr.length()).apply();
                } else write(dir, k, String.valueOf(v));
            }
            prefs(c).edit().putLong("sprites_t", System.currentTimeMillis()).apply();
        } catch (Exception e) { }
    }
    private static void write(File dir, String name, String dataUrl) throws Exception {
        int comma = dataUrl.indexOf(',');
        byte[] b = Base64.decode(comma >= 0 ? dataUrl.substring(comma + 1) : dataUrl, Base64.DEFAULT);
        try (FileOutputStream out = new FileOutputStream(new File(dir, name + ".png"))) { out.write(b); }
    }
    static Bitmap sprite(Context c, String name) {
        File f = new File(new File(c.getFilesDir(), "sprites"), name + ".png");
        if (!f.exists()) return null;
        return BitmapFactory.decodeFile(f.getAbsolutePath());
    }
    static int frames(Context c, String k) { return prefs(c).getInt("frames_" + k, 0); }

    /** 마지막 저장 뒤 흐른 시간만큼 배고픔을 줄여 지금 값을 어림한다 (게임 규칙과 같은 속도). */
    static int hungerNow(Context c) {
        JSONObject s = state(c);
        if (!s.has("hunger")) return -1;
        double hrs = (System.currentTimeMillis() - s.optLong("t", System.currentTimeMillis())) / 3.6e6;
        return (int) Math.max(8, s.optInt("hunger", 80) - 5 * hrs);
    }
    /** '사용 정보 접근'이 허용됐는지 (바탕화면에서만 보이기에 필요). */
    static boolean usageAccess(Context c) {
        try {
            android.app.AppOpsManager ops = (android.app.AppOpsManager) c.getSystemService(Context.APP_OPS_SERVICE);
            int mode = android.os.Build.VERSION.SDK_INT >= 29
                ? ops.unsafeCheckOpNoThrow(android.app.AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), c.getPackageName())
                : ops.checkOpNoThrow(android.app.AppOpsManager.OPSTR_GET_USAGE_STATS, android.os.Process.myUid(), c.getPackageName());
            return mode == android.app.AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) { return false; }
    }
    static boolean night() {
        int h = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        return h >= 22 || h < 8;
    }
}
