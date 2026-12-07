package com.communityhub.editor;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import app.communityhub.translator.ModelSetupActivity;

public class MainActivity extends Activity {
    private static final int BG=0xff101d2e,CARD=0xff1b3045,LINE=0xff304b63,TEXT=0xffeaf3fb,MUTED=0xffa9bfd1,BLUE=0xff8bc9f7,GREEN=0xff64d5a6;
    private static final String[][] LANGS={
        {"ru","🇷🇺","Русский"},{"en","🇺🇸","English"},{"es","🇪🇸","Español"},{"vi","🇻🇳","Tiếng Việt"},{"ar","🇸🇦","العربية"},{"zh","🇹🇼","繁體中文"},{"hr","🇭🇷","Hrvatski"},{"it","🇮🇹","Italiano"},{"pt","🇧🇷","Português (Brasil)"},{"de","🇩🇪","Deutsch"},{"nl","🇳🇱","Nederlands"},{"fr","🇫🇷","Français"},{"zh-hans","🇨🇳","简体中文"},{"ja","🇯🇵","日本語"},{"ko","🇰🇷","한국어"},{"th","🇹🇭","ภาษาไทย"},{"tr","🇹🇷","Türkçe"},{"pl","🇵🇱","Polski"},{"ms","🇲🇾","Bahasa Melayu"},{"id","🇮🇩","Bahasa Indonesia"}
    };
    private Button start,stop,grant,notifications;private TextView status,notifyStatus,modelStatus;private String currentLanguage;
    @Override protected void attachBaseContext(Context base){super.attachBaseContext(AssistantLanguage.context(base));}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);currentLanguage=AssistantLanguage.code(this);getWindow().setStatusBarColor(BG);getWindow().setNavigationBarColor(BG);getWindow().getDecorView().setBackgroundColor(BG);
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(BG);
        LinearLayout body=column();body.setPadding(dp(20),dp(26),dp(20),dp(22));body.setBackgroundColor(BG);body.setLayoutDirection(currentLanguage.equals("ar")?View.LAYOUT_DIRECTION_RTL:View.LAYOUT_DIRECTION_LTR);
        // Edge-to-edge on recent Android: retain the system bar padding.
        scroll.setOnApplyWindowInsetsListener((v,in)->{if(Build.VERSION.SDK_INT>=30){android.graphics.Insets s=in.getInsets(WindowInsets.Type.systemBars());body.setPadding(dp(20)+s.left,dp(26)+s.top,dp(20)+s.right,dp(22)+s.bottom);}return in;});
        LinearLayout hero=column();hero.setGravity(Gravity.CENTER_HORIZONTAL);ImageView logo=new ImageView(this);logo.setImageResource(R.drawable.hub_mark);logo.setContentDescription("Hub Assistant");hero.addView(logo,new LinearLayout.LayoutParams(dp(84),dp(84)));
        TextView name=text("HUB ASSISTANT",24,TEXT,true);name.setGravity(Gravity.CENTER);name.setLetterSpacing(.04f);hero.addView(name);
        TextView subtitle=text(getString(R.string.launch_subtitle),15,MUTED,false);subtitle.setGravity(Gravity.CENTER);hero.addView(subtitle);
        TextView version=text("0.9.1-rc",12,BLUE,false);version.setGravity(Gravity.CENTER);LinearLayout.LayoutParams vp=new LinearLayout.LayoutParams(-1,-2);vp.topMargin=dp(8);hero.addView(version,vp);add(body,hero,22);
        LinearLayout permission=card();status=text("",15,GREEN,true);permission.addView(status);TextView desc=text(getString(R.string.description),13,MUTED,false);desc.setPadding(0,dp(7),0,0);permission.addView(desc);
        grant=action(getString(R.string.grant),false,()->openOverlay());add(permission,grant,0);add(body,permission,12);
        start=action("▶  "+getString(R.string.start),true,()->startAssistant());add(body,start,7);
        stop=action("■  "+getString(R.string.stop),false,()->{stopService(new Intent(this,EditorService.class));new Handler(Looper.getMainLooper()).postDelayed(this::refresh,150);});add(body,stop,18);
        String[] active=LANGS[1];for(String[] l:LANGS)if(l[0].equals(currentLanguage))active=l;
        add(body,row("◎",getString(R.string.launch_language),active[1]+" "+active[2],this::chooseLanguage),8);
        add(body,row("⚙",getString(R.string.window_settings),"",this::windowSettings),8);
        String[] modelLabels=ModelSetupActivity.labels(this,currentLanguage);
        LinearLayout modelCard=card();modelStatus=text("",13,MUTED,false);modelCard.addView(modelStatus);
        add(modelCard,action(modelLabels[0]+" · "+modelLabels[10],false,()->{if(ModelSetupActivity.supported())startActivity(ModelSetupActivity.intent(this,AssistantLanguage.code(this)));else Toast.makeText(this,R.string.translator_unavailable,Toast.LENGTH_LONG).show();}),0);
        add(body,modelCard,8);
        LinearLayout notify=card();notifyStatus=text("",13,MUTED,false);notify.addView(notifyStatus);
        notifications=action(getString(R.string.launch_notifications),false,()->notificationSettings());add(notify,notifications,0);add(body,notify,8);
        add(body,row("ⓘ",getString(R.string.launch_about),"",()->new AlertDialog.Builder(this).setTitle("Hub Assistant").setMessage(getString(R.string.description)+"\n\n0.9.1-rc\nCOMMUNITY HUB · HUB TOOLS").setPositiveButton(android.R.string.ok,null).show()),18);
        TextView footer=text("COMMUNITY HUB · HUB TOOLS",10,MUTED,true);footer.setGravity(Gravity.CENTER);body.addView(footer);scroll.addView(body);setContentView(scroll);refresh();
    }
    private void openOverlay(){try{startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName())));}catch(Exception e){Toast.makeText(this,R.string.permission_needed,Toast.LENGTH_SHORT).show();}}
    private void startAssistant(){if(!Settings.canDrawOverlays(this)){openOverlay();return;}try{startForegroundService(new Intent(this,EditorService.class));moveTaskToBack(true);}catch(RuntimeException e){Toast.makeText(this,R.string.start_error,Toast.LENGTH_LONG).show();}}
    private void notificationSettings(){
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED&&!getPreferences(0).getBoolean("notificationAsked",false)){
            getPreferences(0).edit().putBoolean("notificationAsked",true).apply();requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},7);return;
        }
        try{startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));}catch(Exception ignored){}
    }
    private void refresh(){if(start==null)return;boolean allowed=Settings.canDrawOverlays(this);
        start.setEnabled(allowed);start.setAlpha(allowed?1f:.5f);grant.setVisibility(allowed?View.GONE:View.VISIBLE);
        stop.setEnabled(EditorService.running);stop.setAlpha(EditorService.running?1f:.5f);
        status.setText((allowed?"✓  ":"!  ")+getString(EditorService.running?R.string.running:allowed?R.string.launch_ready:R.string.permission_needed));status.setTextColor(allowed?GREEN:0xffefbd7b);
        if(modelStatus!=null){String[] labels=ModelSetupActivity.labels(this,AssistantLanguage.code(this));boolean supported=ModelSetupActivity.supported(),linked=supported&&ModelSetupActivity.linked(this);modelStatus.setText(supported?labels[linked?19:17]+" · Tencent Hy-MT3 1.8B":getString(R.string.translator_unavailable));modelStatus.setTextColor(linked?GREEN:0xffefbd7b);}
        boolean enabled=getSystemService(NotificationManager.class).areNotificationsEnabled();notifyStatus.setText(getString(enabled?R.string.launch_notifications_on:R.string.launch_notifications_off));notifyStatus.setTextColor(enabled?GREEN:0xffefbd7b);
    }
    @Override public void onResume(){super.onResume();if(currentLanguage!=null&&!currentLanguage.equals(AssistantLanguage.code(this))){recreate();return;}refresh();}
    @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){super.onRequestPermissionsResult(r,p,g);refresh();}
    private void chooseLanguage(){
        LinearLayout list=column();list.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);list.setBackgroundColor(BG);list.setPadding(dp(12),dp(8),dp(12),dp(8));ScrollView sc=new ScrollView(this);sc.addView(list);
        AlertDialog dialog=new AlertDialog.Builder(this).setTitle(R.string.launch_language).setView(sc).setNegativeButton(android.R.string.cancel,null).create();
        for(String[] l:LANGS){String code=l[0];LinearLayout item=row(l[1],l[2],code.equals(currentLanguage)?"✓":"",()->{dialog.dismiss();if(code.equals(currentLanguage))return;AssistantLanguage.set(this,code);if(EditorService.running)startService(new Intent(this,EditorService.class).setAction("language"));recreate();});item.setLayoutDirection(View.LAYOUT_DIRECTION_LTR);if(item.getChildCount()>1&&item.getChildAt(1) instanceof TextView)((TextView)item.getChildAt(1)).setGravity(Gravity.LEFT|Gravity.CENTER_VERTICAL);add(list,item,5);}
        dialog.show();if(dialog.getWindow()!=null)dialog.getWindow().setBackgroundDrawableResource(R.drawable.hub_dialog_background);
    }
    private void windowSettings(){
        SharedPreferences prefs=getSharedPreferences("editorWindow",MODE_PRIVATE);LinearLayout content=column();content.setPadding(dp(16),dp(8),dp(16),dp(8));
        TextView tip=text(getString(R.string.pinch_hint),13,MUTED,false);add(content,tip,8);
        SeekBar size=slider(content,R.string.bubble_size,36,64,prefs.getInt("bubbleSize",44)),opacity=slider(content,R.string.bubble_opacity,50,100,prefs.getInt("bubbleOpacity",90));
        CheckBox collapse=new CheckBox(this);collapse.setText(R.string.auto_collapse);collapse.setChecked(prefs.getBoolean("autoCollapse",true));add(content,collapse,0);
        new AlertDialog.Builder(this).setTitle(R.string.window_settings).setView(content).setNegativeButton(android.R.string.cancel,null).setPositiveButton(android.R.string.ok,(d,w)->{
            prefs.edit().putInt("bubbleSize",36+size.getProgress()).putInt("bubbleOpacity",50+opacity.getProgress()).putBoolean("autoCollapse",collapse.isChecked()).apply();if(EditorService.running)startService(new Intent(this,EditorService.class).setAction("settings"));
        }).show();
    }
    private SeekBar slider(LinearLayout root,int label,int min,int max,int current){TextView t=text(getString(label)+" · "+current,14,TEXT,false);add(root,t,0);SeekBar s=new SeekBar(this);s.setMax(max-min);s.setProgress(current-min);s.setProgressTintList(ColorStateList.valueOf(BLUE));s.setThumbTintList(ColorStateList.valueOf(BLUE));s.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){public void onProgressChanged(SeekBar b,int v,boolean u){t.setText(getString(label)+" · "+(min+v));}public void onStartTrackingTouch(SeekBar b){}public void onStopTrackingTouch(SeekBar b){}});add(root,s,8);return s;}
    private int dp(float n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private LinearLayout column(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);return l;}
    private GradientDrawable bg(int color,int edge,int radius){GradientDrawable g=new GradientDrawable();g.setColor(color);g.setCornerRadius(dp(radius));if(edge!=0)g.setStroke(dp(1),edge);return g;}
    private RippleDrawable ripple(int color,int edge,int radius){return new RippleDrawable(ColorStateList.valueOf(0x307abdf2),bg(color,edge,radius),null);}
    private LinearLayout card(){LinearLayout l=column();l.setPadding(dp(14),dp(12),dp(14),dp(12));l.setBackground(bg(CARD,LINE,13));return l;}
    private TextView text(String s,int size,int color,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
    private void add(LinearLayout root,View v,int gap){LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(-1,-2);p.bottomMargin=dp(gap);root.addView(v,p);}
    private Button action(String title,boolean primary,Runnable action){Button b=new Button(this);b.setText(title);b.setAllCaps(false);b.setTextSize(primary?16:14);b.setTextColor(TEXT);b.setMinHeight(dp(primary?54:44));b.setMinimumHeight(dp(primary?54:44));b.setPadding(dp(10),dp(8),dp(10),dp(8));b.setBackground(ripple(primary?0xff225b8b:0xff20384f,primary?0xff518db9:LINE,11));b.setOnClickListener(v->action.run());return b;}
    private LinearLayout row(String icon,String title,String value,Runnable action){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.HORIZONTAL);l.setGravity(Gravity.CENTER_VERTICAL);l.setPadding(dp(12),dp(12),dp(12),dp(12));l.setMinimumHeight(dp(52));l.setBackground(ripple(CARD,LINE,12));TextView i=text(icon,20,BLUE,true);i.setGravity(Gravity.CENTER);l.addView(i,new LinearLayout.LayoutParams(dp(32),-2));TextView label=text(title,14,TEXT,true);LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);lp.setMarginStart(dp(8));l.addView(label,lp);if(!value.isEmpty()){TextView v=text(value,12,MUTED,false);v.setMaxWidth(dp(110));l.addView(v);}TextView next=text(currentLanguage.equals("ar")?"‹":"›",22,BLUE,false);LinearLayout.LayoutParams np=new LinearLayout.LayoutParams(-2,-2);np.setMarginStart(dp(7));l.addView(next,np);l.setOnClickListener(v->action.run());l.setFocusable(true);return l;}
}
