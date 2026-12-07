package com.communityhub.editor;
import android.content.*;
import android.app.AlarmManager;
public class TimerReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c,Intent i){
        TimerStore store=TimerStore.get(c);String a=i.getAction();
        if(Intent.ACTION_BOOT_COMPLETED.equals(a)||Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)||AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(a)){store.restore();return;}
        if("com.communityhub.editor.WARNING".equals(a)||"com.communityhub.editor.FINISH".equals(a)){String id=i.getStringExtra("id");if(id!=null)store.fire(id,i.getBooleanExtra("warning",false));}
    }
}
