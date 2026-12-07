package com.communityhub.editor;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.webkit.*;
import android.widget.*;
import android.net.Uri;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

public class EditorService extends Service {
    private static final String ORIGIN="https://hub-editor.invalid/", CHANNEL="hub_editor";
    private static final int NOTIFICATION=101;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private WindowManager wm; private TextView bubble; private LinearLayout panel; private WebView web;
    private WindowManager.LayoutParams bp,pp; private boolean bubbleAttached,panelAttached;
    private float downX,downY; private int baseX,baseY; private boolean moved;
    private static final Set<String> ASSETS=new HashSet<>(Arrays.asList("index.html","shell.js","shell.css","message-editor-core.js","message-editor-locales.js","message-editor-tools.js","message-editor.js","message-editor-ui.css"));
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public void onCreate(){super.onCreate();wm=(WindowManager)getSystemService(WINDOW_SERVICE);}
    @Override public int onStartCommand(Intent i,int flags,int id){
        if(i!=null && "stop".equals(i.getAction())){stopSelf();return START_NOT_STICKY;}
        if(!Settings.canDrawOverlays(this)){stopSelf();return START_NOT_STICKY;}
        try{
            NotificationManager nm=getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL,getString(R.string.channel),NotificationManager.IMPORTANCE_LOW));
            PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,EditorService.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            PendingIntent open=PendingIntent.getActivity(this,2,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            Notification n=new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_menu_edit).setContentTitle("Hub Editor").setContentText(getString(R.string.running)).setOngoing(true).setContentIntent(open).addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel,getString(R.string.stop),stop).build()).build();
            if(Build.VERSION.SDK_INT>=34)startForeground(NOTIFICATION,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);else startForeground(NOTIFICATION,n);
            if(!bubbleAttached&&!panelAttached)showBubble();
        }catch(RuntimeException e){stopSelf();}
        return START_NOT_STICKY;
    }
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private int width(){return Build.VERSION.SDK_INT>=30?wm.getCurrentWindowMetrics().getBounds().width():getResources().getDisplayMetrics().widthPixels;}
    private int height(){return Build.VERSION.SDK_INT>=30?wm.getCurrentWindowMetrics().getBounds().height():getResources().getDisplayMetrics().heightPixels;}
    private GradientDrawable bg(int c,int radius){GradientDrawable d=new GradientDrawable();d.setColor(c);d.setCornerRadius(dp(radius));return d;}
    private WindowManager.LayoutParams params(int w,int h,int flags){return new WindowManager.LayoutParams(w,h,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,flags,PixelFormat.TRANSLUCENT);}
    private void clamp(){bp.x=Math.max(0,Math.min(bp.x,width()-bp.width));bp.y=Math.max(0,Math.min(bp.y,height()-bp.height-dp(48)));}
    private void showBubble(){
        if(!Settings.canDrawOverlays(this)){stopSelf();return;}
        if(bubbleAttached)return;
        if(bubble==null){
            bubble=new TextView(this);bubble.setText("✎");bubble.setGravity(Gravity.CENTER);bubble.setTextSize(27);bubble.setTextColor(-1);bubble.setBackground(bg(0xff2467aa,32));bubble.setElevation(dp(5));bubble.setContentDescription(getString(R.string.bubble));
            bp=params(dp(52),dp(52),WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL);bp.gravity=Gravity.TOP|Gravity.LEFT;
            SharedPreferences prefs=getSharedPreferences("bubble",MODE_PRIVATE);bp.x=prefs.getInt("x",width()-dp(62));bp.y=prefs.getInt("y",height()/2);
            bubble.setOnClickListener(v->showPanel());
            bubble.setOnTouchListener((v,e)->{
                switch(e.getActionMasked()){
                    case MotionEvent.ACTION_DOWN:downX=e.getRawX();downY=e.getRawY();baseX=bp.x;baseY=bp.y;moved=false;return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx=e.getRawX()-downX,dy=e.getRawY()-downY;
                        if(Math.hypot(dx,dy)>ViewConfiguration.get(this).getScaledTouchSlop())moved=true;
                        if(moved){bp.x=baseX+Math.round(dx);bp.y=baseY+Math.round(dy);clamp();try{wm.updateViewLayout(bubble,bp);}catch(RuntimeException ex){stopSelf();}}return true;
                    case MotionEvent.ACTION_UP:
                        if(moved)getSharedPreferences("bubble",MODE_PRIVATE).edit().putInt("x",bp.x).putInt("y",bp.y).apply();else v.performClick();return true;
                    case MotionEvent.ACTION_CANCEL:return true;
                    default:return true;
                }
            });
        }
        clamp();try{wm.addView(bubble,bp);bubbleAttached=true;}catch(RuntimeException ex){stopSelf();}
    }
    private void showPanel(){
        if(panelAttached)return;
        if(!Settings.canDrawOverlays(this)){stopSelf();return;}
        try{
            if(panel==null)buildPanel();
            pp=params(Math.min(width()-dp(16),dp(520)),Math.min((int)(height()*.76),dp(700)),WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL);
            pp.gravity=Gravity.CENTER;pp.softInputMode=WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE|WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN;
            wm.addView(panel,pp);panelAttached=true;
            if(bubbleAttached){wm.removeView(bubble);bubbleAttached=false;}
        }catch(RuntimeException e){stopSelf();}
    }
    private void collapse(){
        if(!panelAttached)return;
        InputMethodManager imm=getSystemService(InputMethodManager.class);
        if(web!=null)imm.hideSoftInputFromWindow(web.getWindowToken(),0);
        try{wm.removeView(panel);}catch(RuntimeException ignored){}panelAttached=false;
        showBubble();
    }
    private void buildPanel(){
        panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setBackground(bg(0xff101a29,12));panel.setClipToOutline(true);
        LinearLayout top=new LinearLayout(this);top.setGravity(Gravity.CENTER_VERTICAL);top.setPadding(dp(8),0,dp(8),0);
        TextView title=new TextView(this);title.setText("Hub Editor");title.setTextColor(-1);title.setTextSize(16);top.addView(title,new LinearLayout.LayoutParams(0,dp(48),1));title.setGravity(Gravity.CENTER_VERTICAL);
        Button hide=new Button(this);hide.setText("−");hide.setContentDescription(getString(R.string.collapse));hide.setOnClickListener(v->collapse());top.addView(hide,new LinearLayout.LayoutParams(dp(52),dp(48)));
        Button stop=new Button(this);stop.setText("×");stop.setContentDescription(getString(R.string.stop));stop.setOnClickListener(v->stopSelf());top.addView(stop,new LinearLayout.LayoutParams(dp(52),dp(48)));
        panel.addView(top,new LinearLayout.LayoutParams(-1,-2));
        web=new WebView(this);web.setBackgroundColor(0xff101a29);WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setBlockNetworkLoads(true);s.setJavaScriptCanOpenWindowsAutomatically(false);s.setSupportMultipleWindows(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Bridge(),"HubAndroid");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                Uri u=r.getUrl();String path=u.getPath();String file=path==null?"":path.replaceFirst("^/","");
                if("https".equals(u.getScheme())&&"hub-editor.invalid".equals(u.getHost())&&ASSETS.contains(file)&&"GET".equals(r.getMethod())){
                    try{String mime=file.endsWith(".js")?"application/javascript":file.endsWith(".css")?"text/css":"text/html";return new WebResourceResponse(mime,"UTF-8",getAssets().open(file));}catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail detail){stopSelf();return true;}
        });
        panel.addView(web,new LinearLayout.LayoutParams(-1,0,1));web.loadUrl(ORIGIN+"index.html");
    }
    public final class Bridge {
        @JavascriptInterface public boolean copy(String code){
            if(code==null||code.isEmpty()||code.length()>480)return false;
            FutureTask<Boolean> task=new FutureTask<>(()->{
                if(!panelAttached||panel==null||!panel.hasWindowFocus())return false;
                try{ClipboardManager cm=getSystemService(ClipboardManager.class);cm.setPrimaryClip(ClipData.newPlainText("Hub Editor",code));ui.postDelayed(()->collapse(),140);return true;}catch(RuntimeException ex){return false;}
            });
            ui.post(task);try{return task.get(2,TimeUnit.SECONDS);}catch(Exception e){task.cancel(false);return false;}
        }
    }
    @Override public void onConfigurationChanged(Configuration c){super.onConfigurationChanged(c);if(bubbleAttached){clamp();try{wm.updateViewLayout(bubble,bp);}catch(RuntimeException ex){stopSelf();}}if(panelAttached){pp.width=Math.min(width()-dp(16),dp(520));pp.height=Math.min((int)(height()*.76),dp(700));try{wm.updateViewLayout(panel,pp);}catch(RuntimeException ex){stopSelf();}}}
    @Override public void onDestroy(){ui.removeCallbacksAndMessages(null);if(panelAttached)try{wm.removeView(panel);}catch(RuntimeException ignored){}if(bubbleAttached)try{wm.removeView(bubble);}catch(RuntimeException ignored){}panelAttached=false;bubbleAttached=false;if(web!=null){web.removeJavascriptInterface("HubAndroid");if(web.getParent() instanceof android.view.ViewGroup)((android.view.ViewGroup)web.getParent()).removeView(web);web.destroy();}stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();}
}
