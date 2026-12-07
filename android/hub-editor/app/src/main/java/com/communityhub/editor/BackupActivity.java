package com.communityhub.editor;
import android.app.*;
import android.content.*;
import android.os.*;
import android.net.Uri;
import android.widget.*;
import java.io.*;

public class BackupActivity extends Activity {
    private boolean importing;
    @Override protected void attachBaseContext(Context base){super.attachBaseContext(AssistantLanguage.context(base));}
    @Override public void onCreate(Bundle state){super.onCreate(state);importing=getIntent().getBooleanExtra("import",false);
        if(state!=null)return;
        if(importing){new AlertDialog.Builder(this).setTitle(R.string.import_backup).setMessage(R.string.keep_entries).setPositiveButton(android.R.string.ok,(d,w)->choose()).setNegativeButton(android.R.string.cancel,(d,w)->finish()).setOnCancelListener(d->finish()).show();}
        else choose();
    }
    private void choose(){try{Intent i=new Intent(importing?Intent.ACTION_OPEN_DOCUMENT:Intent.ACTION_CREATE_DOCUMENT);i.setType("application/json");i.addCategory(Intent.CATEGORY_OPENABLE);if(!importing)i.putExtra(Intent.EXTRA_TITLE,"Hub-Assistant-history.json");startActivityForResult(i,31);}catch(Exception e){finish();}}
    @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request!=31)return;if(result!=RESULT_OK||data==null||data.getData()==null){finish();return;}
        Uri uri=data.getData();TextView wait=new TextView(this);wait.setText(R.string.backup);wait.setGravity(android.view.Gravity.CENTER);setContentView(wait);
        new Thread(()->{boolean ok=false;HistoryStore store=new HistoryStore(this);try{
            if(importing){try(InputStream in=getContentResolver().openInputStream(uri)){if(in==null)throw new IOException("open");store.importBackup(in);}}
            else{try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new IOException("open");store.exportBackup(out);}}
            ok=true;
        }catch(Exception ignored){}finally{store.close();}
        final boolean success=ok;runOnUiThread(()->{if(isFinishing()||isDestroyed())return;new AlertDialog.Builder(this).setMessage(success?(importing?R.string.backup_imported:R.string.backup_saved):R.string.backup_error).setPositiveButton(android.R.string.ok,(d,w)->finish()).setOnCancelListener(d->finish()).show();});
        },"hub-backup").start();
    }
}
