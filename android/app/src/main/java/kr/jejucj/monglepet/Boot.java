package kr.jejucj.monglepet;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 폰을 켜거나 앱이 새로 설치되면 알림 예약과 화면 위 펫을 다시 살린다. */
public class Boot extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        FloatingPet.appInFront = false;
        Reminder.schedule(c, Store.prefs(c).getBoolean("notify", true));
        FloatingPet.ensure(c);
    }
}
