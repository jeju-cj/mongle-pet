package kr.jejucj.monglepet;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** 홈 화면 위젯: 우리 아이 얼굴, 배·기분, 밥·쓰담 버튼. */
public class PetWidget extends AppWidgetProvider {
    static final String FEED = "kr.jejucj.monglepet.FEED";
    static final String PAT = "kr.jejucj.monglepet.PAT";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) draw(c, m, id); }

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        String a = i.getAction();
        if (FEED.equals(a) || PAT.equals(a)) {
            boolean feed = FEED.equals(a);
            Store.addPending(c, feed ? "feed" : "pet");
            try {
                JSONObject s = Store.state(c);
                if (feed) { s.put("hunger", Math.min(100, Store.hungerNow(c) + 45)); s.put("t", System.currentTimeMillis()); }
                else s.put("mood", Math.min(100, s.optInt("mood", 70) + 5));
                Store.saveState(c, s.toString());
            } catch (Exception e) { }
            Store.prefs(c).edit().putLong("happy_until", System.currentTimeMillis() + 60_000).apply();
            refresh(c);
        }
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, PetWidget.class))) draw(c, m, id);
    }

    static void draw(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        JSONObject s = Store.state(c);
        if (s.optBoolean("none", false) || !s.has("name")) {
            v.setTextViewText(R.id.name, "몽글펫");
            v.setTextViewText(R.id.status, "앱에서 아이를 데려와 주세요");
        } else {
            int hunger = Store.hungerNow(c), mood = s.optInt("mood", 70);
            boolean happy = System.currentTimeMillis() < Store.prefs(c).getLong("happy_until", 0);
            String face = happy ? "happy" : Store.asleep(c) ? "sleep" : hunger < 35 ? "hungry" : "idle";
            Bitmap b = Store.sprite(c, face);
            if (b == null) b = Store.sprite(c, "idle");
            if (b != null) v.setImageViewBitmap(R.id.pet, b);
            v.setTextViewText(R.id.name, s.optString("name", "몽글펫"));
            String line = happy ? "기분 좋아요!" : Store.asleep(c) ? "쿨쿨 자는 중" : hunger < 35 ? "배고파요" : "배 " + hunger + " · 기분 " + mood;
            v.setTextViewText(R.id.status, line);
        }
        v.setOnClickPendingIntent(R.id.feed, action(c, FEED, 1));
        v.setOnClickPendingIntent(R.id.pat, action(c, PAT, 2));
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.pet, PendingIntent.getActivity(c, 3, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        m.updateAppWidget(id, v);
    }

    private static PendingIntent action(Context c, String a, int code) {
        Intent i = new Intent(c, PetWidget.class).setAction(a);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
