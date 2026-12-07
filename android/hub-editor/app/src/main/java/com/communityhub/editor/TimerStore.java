package com.communityhub.editor;
import android.app.*;
import android.content.*;
import android.os.Build;
import android.os.SystemClock;
import org.json.*;
import java.util.UUID;

final class TimerStore {
    static final int LIMIT=100;
    static final long MAX_MS=366L*86400000L;
    private static final String STORE="assistantTimersV1", KEY="timers";
    private final Context c;
    private static TimerStore singleton;
    static synchronized TimerStore get(Context c){if(singleton==null)singleton=new TimerStore(c);return singleton;}
    TimerStore(Context context){c=context.getApplicationContext();}
    private android.content.SharedPreferences prefs(){return c.getSharedPreferences(STORE,Context.MODE_PRIVATE);}
    private JSONArray read() throws JSONException{return new JSONArray(prefs().getString(KEY,"[]"));}
    private boolean save(JSONArray a){return prefs().edit().putString(KEY,a.toString()).commit();}
    static boolean exact(Context c){AlarmManager a=c.getSystemService(AlarmManager.class);return Build.VERSION.SDK_INT<31||a.canScheduleExactAlarms();}
    static boolean notifications(Context c){return c.getSystemService(NotificationManager.class).areNotificationsEnabled();}
    private PendingIntent intent(String id,boolean warning){
        Intent i=new Intent(c,TimerReceiver.class).setAction(warning?"com.communityhub.editor.WARNING":"com.communityhub.editor.FINISH");
        i.setData(android.net.Uri.parse("hubtimer://"+id+"/"+(warning?"warning":"finish")));
        i.putExtra("id",id);i.putExtra("warning",warning);
        return PendingIntent.getBroadcast(c,0,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    private void alarm(long when,PendingIntent pi){
        AlarmManager am=c.getSystemService(AlarmManager.class);
        try{if(exact(c)){am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,pi);return;}}catch(SecurityException ignored){}
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,pi);
    }
    private void cancel(String id){AlarmManager a=c.getSystemService(AlarmManager.class);a.cancel(intent(id,false));a.cancel(intent(id,true));}
    private void schedule(JSONObject t)throws JSONException{
        String id=t.getString("id");cancel(id);if(t.optBoolean("done"))return;
        long now=System.currentTimeMillis(),end=t.getLong("end"),warn=t.getLong("warn");
        // Overdue timers produce a final notification after boot, not an obsolete advance notice.
        if(end<=now){alarm(now+500,intent(id,false));return;}
        alarm(end,intent(id,false));if(warn>0&&end-warn>now&&!t.optBoolean("warned"))alarm(end-warn,intent(id,true));
    }
    synchronized String list(){try{return read().toString();}catch(Exception e){return "{\"error\":true}";}}
    synchronized String create(String title,long duration,long warning,boolean sound,boolean vibration,String doneText,String warningText){
        if(title==null||title.trim().isEmpty()||title.length()>100||duration<1000||duration>MAX_MS||warning<0||warning>=duration||doneText==null||warningText==null||doneText.length()>160||warningText.length()>160)return "invalid";
        try{JSONArray a=read();if(a.length()>=LIMIT)return "full";
            long now=System.currentTimeMillis();JSONObject t=new JSONObject().put("id",UUID.randomUUID().toString()).put("title",title).put("start",now).put("end",now+duration).put("duration",duration).put("warn",warning).put("sound",sound).put("vibration",vibration).put("done",false).put("warned",false).put("doneText",doneText).put("warningText",warningText);
            a.put(t);if(!save(a))return "error";schedule(t);return "ok";
        }catch(Exception e){return "error";}
    }
    synchronized String remove(String id){
        try{JSONArray a=read(),out=new JSONArray();boolean found=false;for(int i=0;i<a.length();i++){JSONObject t=a.getJSONObject(i);if(id.equals(t.getString("id")))found=true;else out.put(t);}if(!found)return "missing";if(!save(out))return "error";cancel(id);return "ok";}catch(Exception e){return "error";}
    }
    synchronized String restart(String id){
        try{JSONArray a=read();for(int i=0;i<a.length();i++){JSONObject t=a.getJSONObject(i);if(id.equals(t.getString("id"))){long now=System.currentTimeMillis();t.put("start",now).put("end",now+t.getLong("duration")).put("done",false).put("warned",false);if(!save(a))return "error";schedule(t);return "ok";}}return "missing";}catch(Exception e){return "error";}
    }
    synchronized void restore(){try{JSONArray a=read();for(int i=0;i<a.length();i++)schedule(a.getJSONObject(i));}catch(Exception ignored){}}
    synchronized void fire(String id,boolean warning){
        try{
            JSONArray a=read();for(int i=0;i<a.length();i++){
                JSONObject t=a.getJSONObject(i);if(!id.equals(t.getString("id"))||t.optBoolean("done"))continue;
                long now=System.currentTimeMillis(),end=t.getLong("end"),warn=t.getLong("warn");
                if(warning){if(t.optBoolean("warned")||warn<=0||now>=end||now<end-warn-1000)return;t.put("warned",true);}
                else{if(now<end-1000){schedule(t);return;}t.put("done",true);}
                if(!save(a))return;
                if(!notifications(c))return;
                boolean sound=t.optBoolean("sound"),vibrate=t.optBoolean("vibration");
                String channel="hub_timer_"+(sound?"s":"q")+(vibrate?"v":"n");
                NotificationManager nm=c.getSystemService(NotificationManager.class);
                NotificationChannel ch=new NotificationChannel(channel,AssistantLanguage.context(c).getString(R.string.timer_channel),NotificationManager.IMPORTANCE_HIGH);
                if(sound)ch.setSound(android.provider.Settings.System.DEFAULT_NOTIFICATION_URI,new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION).build());else ch.setSound(null,null);
                ch.enableVibration(vibrate);nm.createNotificationChannel(ch);
                Intent open=new Intent(c,MainActivity.class);
                PendingIntent pi=PendingIntent.getActivity(c,0,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
                Notification n=new Notification.Builder(c,channel).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(t.getString("title")).setContentText(t.getString(warning?"warningText":"doneText")).setContentIntent(pi).setAutoCancel(true).build();
                nm.notify(id+(warning?"-warning":"-done"),201,n);return;
            }
        }catch(Exception ignored){}
    }
}
