package com.communityhub.editor;
import android.app.Activity;
import android.os.Bundle;
import android.os.Build;
import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.provider.Settings;
import android.widget.*;
import android.view.*;

public class MainActivity extends Activity {
    private Button start, grant;
    @Override protected void attachBaseContext(android.content.Context base){super.attachBaseContext(AssistantLanguage.context(base));}
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout box = new LinearLayout(this); box.setOrientation(1); int p=dp(20); box.setPadding(p,p,p,p);
        box.setBackgroundColor(0xff101a29);
        TextView title=new TextView(this); title.setText(R.string.heading); title.setTextSize(24); title.setTextColor(-1); box.addView(title);
        TextView desc=new TextView(this); desc.setText(R.string.description); desc.setTextSize(16); desc.setTextColor(0xffc2d5e7); desc.setPadding(0,p,0,p); box.addView(desc);
        grant=button(box,R.string.grant,()->startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:"+getPackageName()))));
        start=button(box,R.string.start,()->{
            if(!Settings.canDrawOverlays(this)){Toast.makeText(this,R.string.permission_needed,Toast.LENGTH_SHORT).show();return;}
            try { startForegroundService(new Intent(this,EditorService.class)); moveTaskToBack(true); }
            catch(RuntimeException e){Toast.makeText(this,R.string.start_error,Toast.LENGTH_LONG).show();}
        });
        button(box,R.string.stop,()->stopService(new Intent(this,EditorService.class)));
        if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},7);
        ScrollView sc=new ScrollView(this);sc.addView(box);setContentView(sc);
    }
    @Override public void onResume(){super.onResume();boolean allowed=Settings.canDrawOverlays(this);if(start!=null)start.setEnabled(allowed);if(grant!=null)grant.setEnabled(!allowed);}
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private Button button(LinearLayout l,int label,Runnable action){Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setOnClickListener(v->action.run());l.addView(b,new LinearLayout.LayoutParams(-1,-2));return b;}
}
