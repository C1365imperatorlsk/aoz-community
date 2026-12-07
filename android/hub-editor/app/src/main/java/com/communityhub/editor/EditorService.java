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
import app.communityhub.translator.TranslatorPanel;
import app.communityhub.translator.ModelSetupActivity;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

public class EditorService extends Service {
    private static final String ORIGIN="https://hub-editor.invalid/", CHANNEL="hub_editor";
    private static final int NOTIFICATION=101;
    static boolean running=false;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private HistoryStore history; private TimerStore timers; private WindowManager wm; private ImageView bubble; private LinearLayout panel; private WebView web;
    private WindowManager.LayoutParams bp,pp; private boolean bubbleAttached,panelAttached;
    private TranslatorPanel translator;
    private View translatorContent;
    private int cachedWidth=-1,cachedLimit=-1,cachedHeight=-1;
    private boolean firstReveal=false;
    private int heightLimit, latestContentHeight=-1; private boolean pinching=false, contentEditable=false; private long geometryGeneration=0; private LinearLayout header;
    private boolean expanded=false; private float compactPercent=45, panelWidthPercent=92, expandedHeight=80, expandedWidth=92; private int bubbleSize=44, bubbleOpacity=90; private boolean autoCollapse=true;
    private float panelDownX,panelDownY; private int panelBaseX,panelBaseY; private float downX,downY; private int baseX,baseY; private boolean moved;
    private static final Set<String> ASSETS=new HashSet<>(Arrays.asList("index.html","shell.js","shell.css","message-editor-core.js","message-editor-locales.js","message-editor-tools.js","message-editor.js","message-editor-ui.css","assistant.js","assistant.css","assistant-dict.js","assistant-tools-dict.js","assistant-i18n.js","assistant-tools.js","editor-i18n.js","fit.js"));
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public void onCreate(){super.onCreate();history=new HistoryStore(this);timers=TimerStore.get(this);timers.restore();wm=(WindowManager)getSystemService(WINDOW_SERVICE); SharedPreferences p=getSharedPreferences("editorWindow",MODE_PRIVATE);compactPercent=readPercent(p,"height",45);panelWidthPercent=readPercent(p,"width",92);expandedHeight=readPercent(p,"expandedHeight",80);expandedWidth=readPercent(p,"expandedWidth",92);bubbleSize=p.getInt("bubbleSize",44);bubbleOpacity=p.getInt("bubbleOpacity",90);autoCollapse=p.getBoolean("autoCollapse",true);}
    @Override public int onStartCommand(Intent i,int flags,int id){
        if(i!=null && "settings".equals(i.getAction()) && running){reloadWindowSettings();return START_NOT_STICKY;}
        if(i!=null && "language".equals(i.getAction()) && running){reloadLanguage();return START_NOT_STICKY;}
        if(i!=null && "stop".equals(i.getAction())){stopSelf();return START_NOT_STICKY;}
        if(!Settings.canDrawOverlays(this)){stopSelf();return START_NOT_STICKY;}
        try{
            NotificationManager nm=getSystemService(NotificationManager.class);
            nm.createNotificationChannel(new NotificationChannel(CHANNEL,localized(R.string.channel),NotificationManager.IMPORTANCE_LOW));
            PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,EditorService.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            PendingIntent open=PendingIntent.getActivity(this,2,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
            Notification n=new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.hub_notification).setContentTitle("Hub Assistant").setContentText(localized(R.string.running)).setOngoing(true).setContentIntent(open).addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_close_clear_cancel,localized(R.string.stop),stop).build()).build();
            if(Build.VERSION.SDK_INT>=34)startForeground(NOTIFICATION,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);else startForeground(NOTIFICATION,n);
            running=true;if(!bubbleAttached&&!panelAttached)showBubble();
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
            bubble=new ImageView(this);bubble.setImageResource(R.drawable.hub_mark);bubble.setScaleType(ImageView.ScaleType.FIT_CENTER);bubble.setElevation(dp(5));bubble.setContentDescription(localized(R.string.bubble));
            bubble.setAlpha(bubbleOpacity/100f);bp=params(dp(bubbleSize),dp(bubbleSize),WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL);bp.gravity=Gravity.TOP|Gravity.LEFT;
            SharedPreferences prefs=getSharedPreferences("bubble",MODE_PRIVATE);bp.x=prefs.getInt("x",width()-dp(bubbleSize+10));bp.y=prefs.getInt("y",height()/2);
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
            heightLimit=panelHeight();int w=panelWidth();
            boolean cached=cachedWidth==w&&cachedLimit==heightLimit&&cachedHeight>0;
            if(!cached)latestContentHeight=-1;
            contentEditable=false;pp=params(w,cached?Math.min(cachedHeight,heightLimit):heightLimit,WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL);
            firstReveal=!cached;panel.setAlpha(cached?1f:0f);
            pp.gravity=Gravity.TOP|Gravity.LEFT;
            SharedPreferences pos=getSharedPreferences("editorWindow",MODE_PRIVATE);pp.x=pos.getInt("x",(width()-pp.width)/2);pp.y=pos.getInt("y",Math.max(dp(8),(height()-pp.height)/2));clampPanel();pp.softInputMode=WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE|WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN;
            wm.addView(panel,pp);panelAttached=true;
            if(translator!=null)translator.refreshModel();
            else {if(!cached)applyExpanded();if(web!=null)web.evaluateJavascript("window.hubAssistantRefresh && window.hubAssistantRefresh()",null);}
            requestFit();ui.removeCallbacks(revealFallback);if(firstReveal)ui.postDelayed(revealFallback,800);
            if(bubbleAttached){wm.removeView(bubble);bubbleAttached=false;}
        }catch(RuntimeException e){stopSelf();}
    }
    private void collapse(){
        if(!panelAttached)return;
        InputMethodManager imm=getSystemService(InputMethodManager.class);
        if(panel!=null)imm.hideSoftInputFromWindow(panel.getWindowToken(),0);
        cacheGeometry();savePosition();if(translator!=null)TranslatorPanel.releaseModel();
        ui.removeCallbacks(revealFallback);
        try{wm.removeView(panel);}catch(RuntimeException ignored){}panelAttached=false;pinching=false;contentEditable=false;geometryGeneration++;ui.removeCallbacks(fitTask);
        showBubble();
    }
    private void buildPanel(){
        panel=new PinchPanel(this);panel.setLayoutDirection(AssistantLanguage.code(this).equals("ar")?View.LAYOUT_DIRECTION_RTL:View.LAYOUT_DIRECTION_LTR);panel.setOrientation(LinearLayout.VERTICAL);panel.setBackground(bg(0xff101a29,12));panel.setClipToOutline(true);
        LinearLayout top=new LinearLayout(this);header=top;top.setGravity(Gravity.CENTER_VERTICAL);top.setPadding(dp(7),dp(3),dp(5),dp(3));top.setBackgroundColor(0xff142638);
        TextView title=new TextView(this);title.setText("Hub Assistant");title.setSingleLine(true);title.setEllipsize(android.text.TextUtils.TruncateAt.END);title.setTextColor(-1);title.setTextSize(13);top.addView(title,new LinearLayout.LayoutParams(0,dp(36),1));title.setGravity(Gravity.CENTER_VERTICAL);
        title.setContentDescription(localized(R.string.drag_window));title.setOnTouchListener((v,e)->{switch(e.getActionMasked()){case MotionEvent.ACTION_DOWN:panelDownX=e.getRawX();panelDownY=e.getRawY();panelBaseX=pp.x;panelBaseY=pp.y;return true;case MotionEvent.ACTION_MOVE:pp.x=panelBaseX+Math.round(e.getRawX()-panelDownX);pp.y=panelBaseY+Math.round(e.getRawY()-panelDownY);clampPanel();try{wm.updateViewLayout(panel,pp);}catch(RuntimeException ignored){}return true;case MotionEvent.ACTION_UP:savePosition();return true;case MotionEvent.ACTION_CANCEL:return true;default:return true;}});
        Button grow=headerButton("↕",R.string.expand_window,()->{expanded=!expanded;resizePanel();applyExpanded();});top.addView(grow,new LinearLayout.LayoutParams(dp(32),dp(36)));
        Button settings=headerButton("⚙",R.string.window_settings,()->showSettings());top.addView(settings,new LinearLayout.LayoutParams(dp(32),dp(36)));
        Button hide=headerButton("−",R.string.collapse,()->collapse());top.addView(hide,new LinearLayout.LayoutParams(dp(32),dp(36)));
        Button stop=headerButton("×",R.string.stop,()->stopSelf());top.addView(stop,new LinearLayout.LayoutParams(dp(32),dp(36)));
        top.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{String label=r-l<dp(300)?"Hub":"Hub Assistant";if(!label.contentEquals(title.getText()))title.setText(label);});
        panel.addView(top,new LinearLayout.LayoutParams(-1,-2));
        web=new WebView(this);web.setBackgroundColor(0xff101a29);WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setBlockNetworkLoads(true);s.setJavaScriptCanOpenWindowsAutomatically(false);s.setSupportMultipleWindows(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Bridge(),"HubAndroid");
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView v,String url){applyExpanded();requestFit();}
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
    private float readPercent(SharedPreferences p,String key,float fallback){Object value=p.getAll().get(key);return value instanceof Number?((Number)value).floatValue():fallback;}
    private int maxWidth(){return Math.max(1,width()-dp(8));}
    private int maxHeight(){return Math.max(1,height()-dp(60));}
    private int minWidth(){return Math.min(maxWidth(),dp(250));}
    private int minHeight(){return Math.min(maxHeight(),dp(275));}
    private int panelWidth(){return PinchGeometry.clamp(Math.round(width()*(expanded?expandedWidth:panelWidthPercent)/100),minWidth(),maxWidth());}
    private int panelHeight(){return PinchGeometry.clamp(Math.round(height()*(expanded?expandedHeight:compactPercent)/100),minHeight(),maxHeight());}
    private void saveSize(){
        float w=100f*pp.width/width(),h=100f*heightLimit/height();
        SharedPreferences.Editor e=getSharedPreferences("editorWindow",MODE_PRIVATE).edit();
        if(expanded){expandedWidth=w;expandedHeight=h;e.putFloat("expandedWidth",w).putFloat("expandedHeight",h);}
        else{panelWidthPercent=w;compactPercent=h;e.putFloat("width",w).putFloat("height",h);}
        e.putInt("x",pp.x).putInt("y",pp.y).apply();
    }
    // Parent sees the second finger before WebView or a header control can consume it.
    // Raw coordinates are stable while WindowManager changes the overlay's origin.
    private final class PinchPanel extends LinearLayout {
        private boolean consuming=false, active=false;
        private int idA=-1,idB=-1,startW,startH,startVisibleH,startX,startY;
        private float startSpan,anchorX,anchorY;
        PinchPanel(Context c){super(c);setMotionEventSplittingEnabled(false);}
        private float rawX(MotionEvent e,int i){return Build.VERSION.SDK_INT>=29?e.getRawX(i):e.getX(i)+e.getRawX()-e.getX();}
        private float rawY(MotionEvent e,int i){return Build.VERSION.SDK_INT>=29?e.getRawY(i):e.getY(i)+e.getRawY()-e.getY();}
        @Override public boolean dispatchTouchEvent(MotionEvent e){
            final int action=e.getActionMasked();
            if(action==MotionEvent.ACTION_DOWN){consuming=false;active=false;}
            if(action==MotionEvent.ACTION_POINTER_DOWN&&!consuming&&panelAttached&&e.getPointerCount()>=2){
                MotionEvent cancel=MotionEvent.obtain(e);cancel.setAction(MotionEvent.ACTION_CANCEL);super.dispatchTouchEvent(cancel);cancel.recycle();
                consuming=true;active=true;idA=e.getPointerId(0);idB=e.getPointerId(1);
                pinching=true;ui.removeCallbacks(fitTask);startW=pp.width;startH=heightLimit;startVisibleH=pp.height;startX=pp.x;startY=pp.y;
                float ax=rawX(e,0),ay=rawY(e,0),bx=rawX(e,1),by=rawY(e,1);
                startSpan=(float)Math.hypot(bx-ax,by-ay);
                // Convert screen midpoint to local WindowManager coordinate origin.
                anchorX=pp.x+(e.getX(0)+e.getX(1))/2f;anchorY=pp.y+(e.getY(0)+e.getY(1))/2f;
                return true;
            }
            if(!consuming)return super.dispatchTouchEvent(e);
            if(active&&action==MotionEvent.ACTION_MOVE){
                int a=e.findPointerIndex(idA),b=e.findPointerIndex(idB);
                if(a>=0&&b>=0){
                    float span=(float)Math.hypot(rawX(e,b)-rawX(e,a),rawY(e,b)-rawY(e,a));
                    PinchGeometry.Rect next=PinchGeometry.resize(startX,startY,startW,startH,anchorX,anchorY,startSpan,span,minWidth(),minHeight(),maxWidth(),maxHeight(),width(),Math.max(1,height()-dp(28)));
                    heightLimit=next.h;pp.width=next.w;pp.height=FitGeometry.fit(heightLimit,latestContentHeight,headerHeight(),minFitHeight());pp.x=next.x;pp.y=Math.round(anchorY-(anchorY-startY)*pp.height/Math.max(1,startVisibleH));clampPanel();
                    try{wm.updateViewLayout(panel,pp);requestFit();}catch(RuntimeException ex){active=false;pinching=false;stopSelf();}
                }
            }
            if(action==MotionEvent.ACTION_POINTER_UP&&(e.getPointerId(e.getActionIndex())==idA||e.getPointerId(e.getActionIndex())==idB)){if(active){saveSize();pinching=false;requestFit();}active=false;}
            if(action==MotionEvent.ACTION_UP||action==MotionEvent.ACTION_CANCEL){if(active){saveSize();pinching=false;requestFit();}active=false;consuming=false;}
            return true;
        }
    }
    private void clampPanel(){pp.x=Math.max(0,Math.min(pp.x,width()-pp.width));pp.y=Math.max(0,Math.min(pp.y,height()-pp.height-dp(28)));}
    private void savePosition(){getSharedPreferences("editorWindow",MODE_PRIVATE).edit().putInt("x",pp.x).putInt("y",pp.y).apply();}
    private void resizePanel(){if(!panelAttached)return;pp.width=panelWidth();heightLimit=panelHeight();latestContentHeight=-1;pp.height=Math.min(pp.height,heightLimit);clampPanel();try{wm.updateViewLayout(panel,pp);requestFit();}catch(RuntimeException ex){stopSelf();}}
    private int headerHeight(){return header!=null&&header.getHeight()>0?header.getHeight():dp(42);}
    private int minFitHeight(){return dp(102);}
    private void cacheGeometry(){if(pp==null)return;cachedWidth=pp.width;cachedLimit=heightLimit;cachedHeight=pp.height;}
    private void reveal(){if(firstReveal&&panelAttached){firstReveal=false;panel.setAlpha(1f);ui.removeCallbacks(revealFallback);}}
    private final Runnable revealFallback=()->{if(panelAttached){cacheGeometry();reveal();}};
    private final Runnable fitTask=()->{
        if(!panelAttached||web==null||pinching||contentEditable)return;
        if(latestContentHeight<0)return;
        int target=FitGeometry.fit(heightLimit,latestContentHeight,headerHeight(),minFitHeight());
        if(Math.abs(pp.height-target)>dp(2)){pp.height=target;clampPanel();try{wm.updateViewLayout(panel,pp);}catch(RuntimeException ex){stopSelf();return;}}
        cacheGeometry();savePosition();reveal();
    };
    private void requestFit(){
        if(!panelAttached||web==null)return;
        if(translator!=null){measureTranslator();return;}
        long generation=++geometryGeneration;
        int available=Math.max(dp(60),heightLimit-headerHeight());
        float density=getResources().getDisplayMetrics().density;
        web.evaluateJavascript("window.hubFitConfigure && window.hubFitConfigure("+Math.round(pp.width/density)+","+Math.round(available/density)+","+generation+")",null);
    }
    private void receiveFit(int cssHeight,int cssWidth,long generation,boolean editing){
        if(!panelAttached||web==null||translator!=null||generation!=geometryGeneration||cssHeight<1||cssHeight>1000000||cssWidth<1)return;
        int actual=web.getWidth();if(actual<=0)return;
        contentEditable=editing;
        if(Math.abs(actual-cssWidth*getResources().getDisplayMetrics().density)>dp(12))return;
        latestContentHeight=(int)Math.min(Integer.MAX_VALUE,Math.ceil(cssHeight*(double)actual/cssWidth));
        ui.removeCallbacks(fitTask);if(!pinching&&!editing)ui.postDelayed(fitTask,55);
    }
    private boolean translatorSupported(){return ModelSetupActivity.supported();}
    private void openModelSettings(){
        if(!translatorSupported()){Toast.makeText(this,localized(R.string.translator_unavailable),Toast.LENGTH_LONG).show();return;}
        try{startActivity(ModelSetupActivity.intent(this,AssistantLanguage.code(this)));collapse();}
        catch(RuntimeException e){android.util.Log.e("HubAssistant","Model settings launch failed",e);Toast.makeText(this,localized(R.string.translator_unavailable),Toast.LENGTH_LONG).show();}
    }
    private void reloadLanguage(){
        String language=AssistantLanguage.code(this);
        closeTranslator(false);
        if(bubble!=null)bubble.setContentDescription(localized(R.string.bubble));
        if(panel!=null){panel.setLayoutDirection(language.equals("ar")?View.LAYOUT_DIRECTION_RTL:View.LAYOUT_DIRECTION_LTR);if(header!=null&&header.getChildCount()==5){int[] ids={R.string.drag_window,R.string.expand_window,R.string.window_settings,R.string.collapse,R.string.stop};for(int n=0;n<5;n++)header.getChildAt(n).setContentDescription(localized(ids[n]));}}
        if(web!=null){geometryGeneration++;latestContentHeight=-1;cachedHeight=-1;web.loadUrl(ORIGIN+"index.html");}
    }
    private boolean openTranslator(){
        if(!panelAttached||!translatorSupported())return false;
        if(translator!=null)return true;
        try{
            Context themed=new ContextThemeWrapper(AssistantLanguage.context(this),R.style.HubTheme);
            translator=new TranslatorPanel(themed,AssistantLanguage.code(this),this::openModelSettings,()->closeTranslator(true));
            translatorContent=translator.view;try{styleTranslator(translator.view);}catch(RuntimeException styling){android.util.Log.w("HubAssistant","Translator styling failed",styling);}
            ui.removeCallbacks(fitTask);geometryGeneration++;latestContentHeight=-1;contentEditable=false;
            web.setVisibility(View.GONE);
            panel.addView(translator.view,new LinearLayout.LayoutParams(-1,0,1));
            translator.view.getChildAt(0).addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{if(b-t!=ob-ot||r-l!=or-ol)measureTranslator();});
            measureTranslator();return true;
        }catch(RuntimeException|LinkageError ex){android.util.Log.e("HubAssistant","Translator panel failed",ex);try{closeTranslator(false);}catch(RuntimeException cleanup){android.util.Log.w("HubAssistant","Translator cleanup failed",cleanup);translator=null;translatorContent=null;if(web!=null)web.setVisibility(View.VISIBLE);}return false;}
    }
    private static final String[] TRANSLATOR_FLAGS={"🇷🇺","🇺🇸","🇪🇸","🇻🇳","🇸🇦","🇹🇼","🇭🇷","🇮🇹","🇧🇷","🇩🇪","🇳🇱","🇫🇷","🇨🇳","🇯🇵","🇰🇷","🇹🇭","🇹🇷","🇵🇱","🇲🇾","🇮🇩"};
    private void styleTranslator(View v){
        if(v instanceof Spinner){
            Spinner spinner=(Spinner)v;android.widget.SpinnerAdapter old=spinner.getAdapter();
            if(old!=null&&(old.getCount()==20||old.getCount()==21)){
                int selected=spinner.getSelectedItemPosition(),offset=old.getCount()==21?1:0;
                String[] names=new String[old.getCount()];for(int n=0;n<names.length;n++)names[n]=(n<offset?"":TRANSLATOR_FLAGS[n-offset]+"  ")+String.valueOf(old.getItem(n));
                ArrayAdapter<String> adapter=new ArrayAdapter<String>(spinner.getContext(),android.R.layout.simple_spinner_item,names){
                    private View style(View row,boolean drop){if(row instanceof TextView){TextView text=(TextView)row;text.setTextColor(0xffeaf3fb);text.setTextSize(13);text.setGravity(Gravity.START|Gravity.CENTER_VERTICAL);text.setSingleLine(false);text.setMaxLines(2);text.setMinHeight(dp(drop?42:38));text.setPadding(dp(6),dp(4),dp(6),dp(4));if(drop)text.setBackgroundColor(0xff1b3045);}return row;}
                    @Override public View getView(int position,View convert,ViewGroup parent){return style(super.getView(position,convert,parent),false);}
                    @Override public View getDropDownView(int position,View convert,ViewGroup parent){return style(super.getDropDownView(position,convert,parent),true);}
                };
                adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);spinner.setAdapter(adapter);if(selected>=0)spinner.setSelection(selected);spinner.setPopupBackgroundDrawable(bg(0xff101d2e,9));
            }
        }else if(v instanceof Button){
            Button b=(Button)v;boolean primary=b.getCurrentTextColor()==android.graphics.Color.BLACK;b.setTextColor(0xffeaf3fb);b.setAllCaps(false);
            b.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(0x3376b8ec),bg(primary?0xff225b8b:0xff20384f,9),null));
        }
        if(v instanceof ViewGroup){ViewGroup group=(ViewGroup)v;for(int n=0;n<group.getChildCount();n++)styleTranslator(group.getChildAt(n));}
    }
    private void measureTranslator(){
        if(!panelAttached||translator==null||pinching)return;
        View focused=translator.view.findFocus();
        if(focused instanceof EditText){android.graphics.Rect visible=new android.graphics.Rect();panel.getWindowVisibleDisplayFrame(visible);if(visible.height()<height()-dp(160)){reveal();return;}}
        View content=translator.view.getChildAt(0);
        if(content==null)return;
        content.measure(View.MeasureSpec.makeMeasureSpec(Math.max(dp(1),pp.width),View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(0,View.MeasureSpec.UNSPECIFIED));
        latestContentHeight=content.getMeasuredHeight();contentEditable=false;
        ui.removeCallbacks(fitTask);ui.postDelayed(fitTask,40);
    }
    private void closeTranslator(boolean goHome){
        if(translator!=null){translator.dispose();TranslatorPanel.releaseModel();if(translator.view.getParent()==panel)panel.removeView(translator.view);translator=null;translatorContent=null;}
        if(web!=null){web.setVisibility(View.VISIBLE);if(goHome)web.evaluateJavascript("window.hubAssistantGoHome && window.hubAssistantGoHome()",null);}
        latestContentHeight=-1;contentEditable=false;requestFit();
    }
    private void applyExpanded(){if(web!=null)web.evaluateJavascript("window.hubEditorSetExpanded && window.hubEditorSetExpanded("+expanded+");window.hubEditorSetAutoCollapse && window.hubEditorSetAutoCollapse("+autoCollapse+")",null);}
    private Button headerButton(String t,int description,Runnable action){Button b=new Button(this);b.setText(t);b.setTextSize(15);b.setTextColor(0xffc6e4fa);b.setAllCaps(false);b.setMinWidth(0);b.setMinimumWidth(0);b.setMinHeight(0);b.setMinimumHeight(0);b.setPadding(0,0,0,0);b.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(0x3376b8ec),bg(0xff20384f,8),null));b.setContentDescription(localized(description));b.setOnClickListener(v->action.run());return b;}
    private SeekBar slider(LinearLayout l,int label,int min,int max,int value){TextView t=new TextView(this);t.setText(localized(label)+" · "+value);l.addView(t);SeekBar bar=new SeekBar(this);bar.setMax(max-min);bar.setProgress(value-min);bar.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){public void onProgressChanged(SeekBar b,int p,boolean user){t.setText(localized(label)+" · "+(p+min));}public void onStartTrackingTouch(SeekBar b){}public void onStopTrackingTouch(SeekBar b){}});l.addView(bar);return bar;}
    private void showSettings(){
        if(panel==null||!panelAttached)return;
        LinearLayout l=new LinearLayout(this);l.setOrientation(1);int p=dp(12);l.setPadding(p,p,p,p);l.setBackground(bg(0xff17293b,10));
        TextView hint=new TextView(this);hint.setText(localized(R.string.pinch_hint));l.addView(hint);
        SeekBar bs=slider(l,R.string.bubble_size,36,64,bubbleSize),bo=slider(l,R.string.bubble_opacity,50,100,bubbleOpacity);
        CheckBox ac=new CheckBox(this);ac.setText(localized(R.string.auto_collapse));ac.setChecked(autoCollapse);l.addView(ac);
        Button done=new Button(this);done.setText(AssistantLanguage.context(this).getString(android.R.string.ok));l.addView(done);
        android.widget.PopupWindow popup=new android.widget.PopupWindow(l,Math.min(pp.width,dp(340)),-2,true);popup.setBackgroundDrawable(bg(0xff17293b,10));popup.setOutsideTouchable(true);popup.setElevation(dp(8));
        done.setOnClickListener(v->{bubbleSize=bs.getProgress()+36;bubbleOpacity=bo.getProgress()+50;autoCollapse=ac.isChecked();getSharedPreferences("editorWindow",MODE_PRIVATE).edit().putInt("bubbleSize",bubbleSize).putInt("bubbleOpacity",bubbleOpacity).putBoolean("autoCollapse",autoCollapse).apply();if(bubble!=null){bp.width=bp.height=dp(bubbleSize);bubble.setAlpha(bubbleOpacity/100f);}popup.dismiss();savePosition();applyExpanded();});
        popup.showAtLocation(panel,Gravity.CENTER,0,0);
    }
    private void reloadWindowSettings(){
        SharedPreferences p=getSharedPreferences("editorWindow",MODE_PRIVATE);bubbleSize=p.getInt("bubbleSize",44);bubbleOpacity=p.getInt("bubbleOpacity",90);autoCollapse=p.getBoolean("autoCollapse",true);
        if(bubble!=null){bp.width=bp.height=dp(bubbleSize);bubble.setAlpha(bubbleOpacity/100f);clamp();if(bubbleAttached)try{wm.updateViewLayout(bubble,bp);}catch(RuntimeException ex){stopSelf();}}
        applyExpanded();
    }
    private boolean focused(){return panelAttached&&panel!=null&&panel.hasWindowFocus();}
    private <T> T onUi(Callable<T> action,T fallback){
        FutureTask<T> task=new FutureTask<>(action);ui.post(task);
        try{return task.get(3,TimeUnit.SECONDS);}catch(Exception e){task.cancel(false);return fallback;}
    }
    private boolean writeClipboard(String value){
        return onUi(()->{
            if(!focused())return false;
            ClipboardManager cm=getSystemService(ClipboardManager.class);
            cm.setPrimaryClip(ClipData.newPlainText("Hub Assistant",value));
            if(autoCollapse)ui.postDelayed(()->collapse(),140);
            return true;
        },false);
    }
    private void historyError(){
        ui.post(()->Toast.makeText(this,localized(R.string.history_not_saved),Toast.LENGTH_SHORT).show());
    }
    private String localized(int id){return AssistantLanguage.context(this).getString(id);}
    public final class Bridge {
        @JavascriptInterface public boolean openTranslator(){
            if(!translatorSupported())return false;
            ui.post(()->{if(panelAttached&&!EditorService.this.openTranslator()&&web!=null)web.evaluateJavascript("window.hubAssistantTranslatorFailed && window.hubAssistantTranslatorFailed()",null);});return true;
        }
        @JavascriptInterface public String modelActionLabel(){return ModelSetupActivity.labels(EditorService.this,AssistantLanguage.code(EditorService.this))[10];}
        @JavascriptInterface public String modelStateLabel(){if(!translatorSupported())return localized(R.string.translator_unavailable);return ModelSetupActivity.labels(EditorService.this,AssistantLanguage.code(EditorService.this))[ModelSetupActivity.linked(EditorService.this)?19:17];}
        @JavascriptInterface public void openModelSettings(){ui.post(()->{if(panelAttached)EditorService.this.openModelSettings();});}
        @JavascriptInterface public void reportContentSize(int cssHeight,int cssWidth,long generation,boolean editing){ui.post(()->receiveFit(cssHeight,cssWidth,generation,editing));}
        @JavascriptInterface public String getLanguage(){return AssistantLanguage.code(EditorService.this);}
        @JavascriptInterface public boolean changeLanguage(String language){
            if(!AssistantLanguage.set(EditorService.this,language))return false;
            ui.post(()->reloadLanguage());return true;
        }
        @JavascriptInterface public void setLanguage(String language){if(!AssistantLanguage.code(EditorService.this).equals(language))changeLanguage(language);}
        @JavascriptInterface public String listTimers(){return timers.list();}
        @JavascriptInterface public String createTimer(String title,long duration,long warning,boolean sound,boolean vibrate,String doneText,String warningText){return timers.create(title,duration,warning,sound,vibrate,doneText,warningText);}
        @JavascriptInterface public String removeTimer(String id){return timers.remove(id);}
        @JavascriptInterface public String restartTimer(String id){return timers.restart(id);}
        @JavascriptInterface public boolean exactTimers(){return TimerStore.exact(EditorService.this);}
        @JavascriptInterface public boolean timerNotifications(){return TimerStore.notifications(EditorService.this);}
        @JavascriptInterface public void openTimerSettings(boolean exact){
            ui.post(()->{if(!focused())return;try{
                Intent i=exact&&Build.VERSION.SDK_INT>=31?new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getPackageName())):new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName());
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);startActivity(i);
            }catch(Exception ignored){}});
        }
        @JavascriptInterface public String copyCalculation(String text){
            if(text==null||text.isEmpty()||text.length()>100000)return "invalid";
            if(!writeClipboard(text))return "no_focus";
            try{String code=history.saveClip(text,"history");if(!code.equals("ok")&&!code.equals("duplicate"))historyError();}catch(Exception e){historyError();}
            return "ok";
        }

        @JavascriptInterface public boolean copy(String code){
            if(code==null||code.isEmpty()||code.length()>480)return false;
            if(!writeClipboard(code))return false;
            try{String result=history.saveClip(code,"editor");if(!result.equals("ok")&&!result.equals("duplicate"))historyError();}catch(Exception e){historyError();}
            return true;
        }
        @JavascriptInterface public String importClipboard(){
            // Only called by a visible, explicit user action. No clipboard listener or polling.
            String[] result=onUi(()->{
                if(!focused())return new String[]{"no_focus"};
                ClipboardManager cm=getSystemService(ClipboardManager.class);
                ClipData clip=cm.getPrimaryClip();
                if(clip==null||clip.getItemCount()==0)return new String[]{"empty"};
                PersistableBundle extras=clip.getDescription().getExtras();
                if(extras!=null&&extras.getBoolean("android.content.extra.IS_SENSITIVE",false))return new String[]{"sensitive"};
                CharSequence value=clip.getItemAt(0).getText();
                if(value==null)return new String[]{"unsupported"};
                return new String[]{"text",value.toString()};
            },new String[]{"error"});
            if(!result[0].equals("text"))return result[0];
            try{return history.saveClip(result[1],"import");}catch(Exception e){return "error";}
        }
        @JavascriptInterface public String listEntries(String kind,String query,boolean pinned,int offset,String folder){
            try{return history.list(kind,query,pinned,offset,folder);}catch(Exception e){return "{\"error\":true}";}
        }
        @JavascriptInterface public String folders(){try{return history.folders();}catch(Exception e){return "[]";}}
        @JavascriptInterface public void backup(boolean importing){ui.post(()->{if(!focused())return;try{Intent i=new Intent(EditorService.this,BackupActivity.class).putExtra("import",importing).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);startActivity(i);collapse();}catch(Exception ignored){}});}
        @JavascriptInterface public String getEntry(long id){
            try{org.json.JSONObject e=history.entry(id);return e==null?"null":e.toString();}catch(Exception e){return "null";}
        }
        @JavascriptInterface public boolean pinEntry(long id,boolean pinned){try{return history.pin(id,pinned);}catch(Exception e){return false;}}
        @JavascriptInterface public boolean deleteEntry(long id){try{return history.delete(id);}catch(Exception e){return false;}}
        @JavascriptInterface public String saveNote(long id,String title,String body,String folder,int color){try{return history.saveNote(id,title,body,folder,color);}catch(Exception e){return "error";}}
        @JavascriptInterface public String editClip(long id,String body){try{return history.editClip(id,body);}catch(Exception e){return "error";}}
        @JavascriptInterface public String copyEntry(long id){
            try{
                org.json.JSONObject e=history.entry(id);
                if(e==null)return "missing";
                String text=e.getString("text");
                if(!HistoryStore.validText(text))return "too_long";
                if(!writeClipboard(text))return "no_focus";
                String status=history.saveClip(text,e.getString("kind").equals("note")?"note":"history");
                if(!status.equals("ok")&&!status.equals("duplicate"))historyError();
                return "ok";
            }catch(Exception e){return "error";}
        }
    }
    @Override public void onConfigurationChanged(Configuration c){super.onConfigurationChanged(c);if(bubbleAttached){clamp();try{wm.updateViewLayout(bubble,bp);}catch(RuntimeException ex){stopSelf();}}if(panelAttached){resizePanel();}}
    @Override public void onDestroy(){running=false;closeTranslator(false);ui.removeCallbacksAndMessages(null);if(panelAttached)try{wm.removeView(panel);}catch(RuntimeException ignored){}if(bubbleAttached)try{wm.removeView(bubble);}catch(RuntimeException ignored){}panelAttached=false;bubbleAttached=false;if(web!=null){web.removeJavascriptInterface("HubAndroid");if(web.getParent() instanceof android.view.ViewGroup)((android.view.ViewGroup)web.getParent()).removeView(web);web.destroy();}stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();}
}
