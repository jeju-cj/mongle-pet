package kr.jejucj.monglepet;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import org.json.JSONObject;

/** 몇 시간마다 살펴보고 배가 고프면 알림을 보낸다. 밤(22시~8시)에는 보내지 않는다. */
public class Reminder extends BroadcastReceiver {
    static void schedule(Context c, boolean on) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 10, new Intent(c, Reminder.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        am.cancel(pi);
        if (on) am.setInexactRepeating(AlarmManager.RTC, System.currentTimeMillis() + AlarmManager.INTERVAL_HOUR * 3, AlarmManager.INTERVAL_HOUR * 3, pi);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        PetWidget.refresh(c);
        WalkWidget.refresh(c);
        if (Store.night() || !Store.prefs(c).getBoolean("notify", true)) return;
        int hunger = Store.hungerNow(c);
        if (hunger < 0 || hunger >= 35) return;
        JSONObject s = Store.state(c);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel("care", "돌봄 알림", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(c, 11, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, "care") : new Notification.Builder(c);
        b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle(s.optString("name", "우리 아이") + " 배고파해요")
            .setContentText("밥 그릇을 보며 기다리고 있어요").setAutoCancel(true).setContentIntent(open);
        try { nm.notify(1, b.build()); } catch (Exception e) { }
    }
}
