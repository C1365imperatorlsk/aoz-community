package app.communityhub.translator;

import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.os.storage.StorageManager;
import android.view.*;
import android.widget.*;
import java.util.Arrays;
import java.util.Locale;

/** Explicit model setup, independent of ML Kit and the floating translator panel.
 * The browser handles the download; the app remains offline and verifies the selected local file.
 */
public final class ModelSetupActivity extends Activity {
    private static final int SELECT=907, BG=0xff101d2e, TEXT=0xffeaf3fb, MUTED=0xffa9bfd1, GREEN=0xff64d5a6;
    private String[] s; private TextView status; private Button pick,download;
    private boolean checking=false,failed=false;
    public static boolean supported(){return android.os.Process.is64Bit()&&Arrays.asList(Build.SUPPORTED_ABIS).contains("arm64-v8a");}
    public static String[] labels(Context c,String locale){return TranslatorPanel.labels(c,locale);}
    public static boolean linked(Context c){
        if(!supported()||!TencentEngine.linked(c))return false;
        String stored=c.getSharedPreferences("hub.translator.hy3.v1",0).getString("hy_mt3_verified_uri","");
        if(stored.isEmpty())return false;
        try(ParcelFileDescriptor fd=c.getContentResolver().openFileDescriptor(Uri.parse(stored),"r")){return fd!=null&&fd.getStatSize()==TencentEngine.BYTES;}
        catch(Exception e){return false;}
    }
    public static Intent intent(Context c,String locale){return new Intent(c,ModelSetupActivity.class).putExtra("locale",locale).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        String locale=getIntent().getStringExtra("locale");if(locale==null)locale="en";s=labels(this,locale);
        getWindow().setStatusBarColor(BG);getWindow().setNavigationBarColor(BG);
        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackgroundColor(BG);
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(dp(20),dp(24),dp(20),dp(24));root.setBackgroundColor(BG);root.setLayoutDirection("ar".equals(locale)?View.LAYOUT_DIRECTION_RTL:View.LAYOUT_DIRECTION_LTR);
        scroll.setOnApplyWindowInsetsListener((v,in)->{if(Build.VERSION.SDK_INT>=30){android.graphics.Insets bars=in.getInsets(WindowInsets.Type.systemBars());root.setPadding(dp(20)+bars.left,dp(24)+bars.top,dp(20)+bars.right,dp(24)+bars.bottom);}return in;});
        root.addView(label(s[0]+" · "+s[10],21,TEXT));
        root.addView(label("Tencent Hy-MT3 1.8B · Q4_K_M · 1,35 GB",17,TEXT));
        status=label("",15,MUTED);status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);root.addView(status);
        root.addView(label(s[20]+"\n"+TencentEngine.FILE,14,MUTED));
        download=button(s[11],()->{try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(TencentEngine.URL)));}catch(ActivityNotFoundException ex){failed=true;status.setText(s[20]+"\n"+TencentEngine.URL);}});
        root.addView(download);
        pick=button(s[10],()->{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);try{startActivityForResult(i,SELECT);}catch(ActivityNotFoundException ex){failed=true;status.setText(s[20]);}});
        root.addView(pick);root.addView(button(s[22],this::finish));scroll.addView(root);setContentView(scroll);refresh();
    }
    @Override protected void onResume(){super.onResume();if(status!=null&&!checking&&!failed)refresh();}
    private void refresh(){
        boolean ready=linked(this);
        status.setText(s[ready?19:17]);status.setTextColor(ready?GREEN:0xffefbd7b);
        pick.setEnabled(supported()&&!checking);download.setEnabled(supported()&&!checking);
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);if(request!=SELECT||result!=RESULT_OK||data==null||data.getData()==null||checking)return;
        checking=true;failed=false;pick.setEnabled(false);download.setEnabled(false);status.setText(s[18]);
        TencentEngine.connect(this,data.getData()).addOnCompleteListener(t->runOnUiThread(()->{
            if(isFinishing()||isDestroyed())return;
            checking=false;failed=!t.isSuccessful();refresh();
            if(failed){status.setText(s[20]);status.setTextColor(0xffefbd7b);android.util.Log.w("HubAssistant","Model file validation failed",t.getException());}
        }));
    }
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView label(String t,int size,int color){TextView v=new TextView(this);v.setText(t);v.setTextColor(color);v.setTextSize(size);v.setPadding(0,dp(6),0,dp(10));return v;}
    private Button button(String t,Runnable r){Button b=new Button(this);b.setText(t);b.setAllCaps(false);b.setTextColor(TEXT);b.setMinHeight(dp(48));b.setOnClickListener(v->r.run());return b;}
}
