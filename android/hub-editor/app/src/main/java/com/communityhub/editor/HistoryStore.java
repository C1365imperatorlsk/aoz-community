package com.communityhub.editor;

import android.content.*;
import android.database.Cursor;
import android.database.sqlite.*;
import org.json.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

/** Private on-device text history. No background access to the system clipboard. */
final class HistoryStore extends SQLiteOpenHelper {
    static final int MAX_TEXT=100000, MAX_CLIPS=10000, MAX_NOTES=2000, PAGE=30;
    private static final long MAX_UNITS=50_000_000L;
    HistoryStore(Context c){super(c,"assistant-local.db",null,1);}
    @Override public void onCreate(SQLiteDatabase d){
        d.execSQL("CREATE TABLE entries(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,search_key TEXT NOT NULL,digest TEXT,source TEXT NOT NULL,units INTEGER NOT NULL,pinned INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL)");
        d.execSQL("CREATE UNIQUE INDEX exact_clip ON entries(digest) WHERE kind='clip'");
        d.execSQL("CREATE INDEX entry_order ON entries(kind,pinned DESC,updated DESC,id DESC)");
    }
    @Override public void onUpgrade(SQLiteDatabase d,int oldVersion,int newVersion){throw new IllegalStateException("Missing migration");}
    private static String hash(String s){
        try{byte[] b=MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));StringBuilder out=new StringBuilder(64);for(byte v:b)out.append(String.format(Locale.ROOT,"%02x",v&255));return out.toString();}catch(Exception e){throw new IllegalStateException(e);}
    }
    static boolean validText(String body){return body!=null&&!body.isEmpty()&&body.length()<=MAX_TEXT;}
    private boolean room(SQLiteDatabase d,String kind,long exclude,int units,boolean newRow){
        try(Cursor c=d.rawQuery("SELECT count(*),coalesce(sum(units),0) FROM entries WHERE kind=? AND id<>?",new String[]{kind,Long.toString(exclude)})){
            c.moveToFirst();if(newRow&&c.getLong(0)>=(kind.equals("clip")?MAX_CLIPS:MAX_NOTES))return false;
        }
        try(Cursor c=d.rawQuery("SELECT coalesce(sum(units),0) FROM entries WHERE id<>?",new String[]{Long.toString(exclude)})){c.moveToFirst();return c.getLong(0)+units<=MAX_UNITS;}
    }
    private ContentValues values(String kind,String title,String body,String source){
        ContentValues v=new ContentValues();v.put("kind",kind);v.put("title",title);v.put("body",body);v.put("search_key",(title+"\n"+body).toLowerCase(Locale.ROOT));v.put("source",source);v.put("units",body.length());v.put("updated",System.currentTimeMillis());if(kind.equals("clip"))v.put("digest",hash(body));else v.putNull("digest");return v;
    }
    synchronized String saveClip(String body,String source){
        if(!validText(body))return body!=null&&body.length()>MAX_TEXT?"too_long":"empty";
        if(!source.equals("editor")&&!source.equals("note")&&!source.equals("import")&&!source.equals("history"))source="import";
        SQLiteDatabase d=getWritableDatabase();d.beginTransaction();
        try{
            String digest=hash(body);
            try(Cursor c=d.rawQuery("SELECT id,body FROM entries WHERE kind='clip' AND digest=?",new String[]{digest})){
                if(c.moveToFirst()){
                    if(!body.equals(c.getString(1)))return "error";
                    ContentValues v=new ContentValues();v.put("updated",System.currentTimeMillis());d.update("entries",v,"id=?",new String[]{Long.toString(c.getLong(0))});d.setTransactionSuccessful();return "duplicate";
                }
            }
            if(!room(d,"clip",0,body.length(),true))return "full";
            d.insertOrThrow("entries",null,values("clip","",body,source));d.setTransactionSuccessful();return "ok";
        }finally{d.endTransaction();}
    }
    synchronized String saveNote(long id,String title,String body){
        if(title==null||title.length()>100)return "too_long";
        if(!validText(body))return body!=null&&body.length()>MAX_TEXT?"too_long":"empty";
        SQLiteDatabase d=getWritableDatabase();d.beginTransaction();
        try{
            if(id!=0&&!exists(d,id,"note"))return "missing";
            if(!room(d,"note",id,body.length(),id==0))return "full";
            ContentValues v=values("note",title,body,"note");
            if(id==0)d.insertOrThrow("entries",null,v);else d.update("entries",v,"id=? AND kind='note'",new String[]{Long.toString(id)});
            d.setTransactionSuccessful();return "ok";
        }finally{d.endTransaction();}
    }
    synchronized String editClip(long id,String body){
        if(!validText(body))return body!=null&&body.length()>MAX_TEXT?"too_long":"empty";
        SQLiteDatabase d=getWritableDatabase();d.beginTransaction();
        try{
            if(!exists(d,id,"clip"))return "missing";
            try(Cursor c=d.rawQuery("SELECT id FROM entries WHERE kind='clip' AND digest=? AND id<>?",new String[]{hash(body),Long.toString(id)})){if(c.moveToFirst())return "already_exists";}
            if(!room(d,"clip",id,body.length(),false))return "full";
            ContentValues v=new ContentValues();v.put("body",body);v.put("search_key",body.toLowerCase(Locale.ROOT));v.put("digest",hash(body));v.put("units",body.length());v.put("updated",System.currentTimeMillis());
            d.update("entries",v,"id=? AND kind='clip'",new String[]{Long.toString(id)});d.setTransactionSuccessful();return "ok";
        }finally{d.endTransaction();}
    }
    private boolean exists(SQLiteDatabase d,long id,String kind){
        try(Cursor c=d.rawQuery("SELECT 1 FROM entries WHERE id=? AND kind=?",new String[]{Long.toString(id),kind})){return c.moveToFirst();}
    }
    private static JSONObject json(Cursor c)throws JSONException{
        JSONObject o=new JSONObject();o.put("id",c.getLong(0));o.put("title",c.getString(1));o.put("text",c.getString(2));o.put("source",c.getString(3));o.put("length",c.getInt(4));o.put("pinned",c.getInt(5)!=0);o.put("time",c.getLong(6));return o;
    }
    synchronized String list(String kind,String search,boolean pinned,int offset)throws JSONException{
        if(!kind.equals("clip")&&!kind.equals("note"))throw new IllegalArgumentException("kind");
        String q=search==null?"":search.substring(0,Math.min(200,search.length())).toLowerCase(Locale.ROOT);
        SQLiteDatabase d=getReadableDatabase();JSONArray rows=new JSONArray();int total=0;boolean more=false;
        String where="kind=? AND instr(search_key,?)>0"+(pinned?" AND pinned=1":"");
        try(Cursor c=d.rawQuery("SELECT count(*) FROM entries WHERE "+where,new String[]{kind,q})){c.moveToFirst();total=c.getInt(0);}
        int off=Math.max(0,Math.min(MAX_CLIPS,offset));
        try(Cursor c=d.rawQuery("SELECT id,title,substr(body,1,240),source,units,pinned,updated FROM entries WHERE "+where+" ORDER BY pinned DESC,updated DESC,id DESC LIMIT 31 OFFSET "+off,new String[]{kind,q})){
            while(c.moveToNext()){if(rows.length()==PAGE){more=true;break;}rows.put(json(c));}
        }
        return new JSONObject().put("rows",rows).put("total",total).put("more",more).toString();
    }
    synchronized JSONObject entry(long id)throws JSONException{
        try(Cursor c=getReadableDatabase().rawQuery("SELECT id,title,body,source,units,pinned,updated,kind FROM entries WHERE id=?",new String[]{Long.toString(id)})){
            if(!c.moveToFirst())return null;return json(c).put("kind",c.getString(7));
        }
    }
    synchronized boolean pin(long id,boolean pinned){ContentValues v=new ContentValues();v.put("pinned",pinned?1:0);return getWritableDatabase().update("entries",v,"id=?",new String[]{Long.toString(id)})==1;}
    synchronized boolean delete(long id){return getWritableDatabase().delete("entries","id=?",new String[]{Long.toString(id)})==1;}
}
