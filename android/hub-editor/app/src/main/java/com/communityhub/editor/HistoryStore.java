package com.communityhub.editor;

import android.content.*;
import android.database.Cursor;
import android.database.sqlite.*;
import org.json.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import android.util.JsonReader;
import android.util.JsonWriter;
import java.io.*;

/** Private on-device text history. No background access to the system clipboard. */
final class HistoryStore extends SQLiteOpenHelper {
    static final int MAX_TEXT=100000, MAX_CLIPS=10000, MAX_NOTES=2000, PAGE=30;
    private static final long MAX_UNITS=50_000_000L;
    HistoryStore(Context c){super(c,"assistant-local.db",null,2);}
    @Override public void onCreate(SQLiteDatabase d){
        d.execSQL("CREATE TABLE entries(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL,search_key TEXT NOT NULL,digest TEXT,source TEXT NOT NULL,units INTEGER NOT NULL,pinned INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL,folder TEXT NOT NULL DEFAULT '',color INTEGER NOT NULL DEFAULT 0)");
        d.execSQL("CREATE UNIQUE INDEX exact_clip ON entries(digest) WHERE kind='clip'");
        d.execSQL("CREATE INDEX entry_order ON entries(kind,pinned DESC,updated DESC,id DESC)");
    }
    @Override public void onUpgrade(SQLiteDatabase d,int oldVersion,int newVersion){if(oldVersion==1&&newVersion==2){d.execSQL("ALTER TABLE entries ADD COLUMN folder TEXT NOT NULL DEFAULT ''");d.execSQL("ALTER TABLE entries ADD COLUMN color INTEGER NOT NULL DEFAULT 0");return;}throw new IllegalStateException("Missing migration");}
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
    synchronized String saveNote(long id,String title,String body,String folder,int color){
        if(folder==null||folder.length()>80||color<0||color>3)return "invalid";
        if(title==null||title.length()>100)return "too_long";
        if(!validText(body))return body!=null&&body.length()>MAX_TEXT?"too_long":"empty";
        SQLiteDatabase d=getWritableDatabase();d.beginTransaction();
        try{
            if(id!=0&&!exists(d,id,"note"))return "missing";
            if(!room(d,"note",id,body.length(),id==0))return "full";
            ContentValues v=values("note",title,body,"note");v.put("folder",folder.trim());v.put("color",color);v.put("search_key",(title+"\n"+folder+"\n"+body).toLowerCase(Locale.ROOT));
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
        JSONObject o=new JSONObject();o.put("id",c.getLong(0));o.put("title",c.getString(1));o.put("text",c.getString(2));o.put("source",c.getString(3));o.put("length",c.getInt(4));o.put("pinned",c.getInt(5)!=0);o.put("time",c.getLong(6));o.put("folder",c.getString(7));o.put("color",c.getInt(8));return o;
    }
    synchronized String list(String kind,String search,boolean pinned,int offset,String folder)throws JSONException{
        if(!kind.equals("clip")&&!kind.equals("note"))throw new IllegalArgumentException("kind");
        String q=search==null?"":search.substring(0,Math.min(200,search.length())).toLowerCase(Locale.ROOT);
        SQLiteDatabase d=getReadableDatabase();JSONArray rows=new JSONArray();int total=0;boolean more=false;
        String where="kind=? AND instr(search_key,?)>0"+(pinned?" AND pinned=1":"");
        String[] args=new String[]{kind,q};if(kind.equals("note")&&folder!=null&&!folder.isEmpty()){where+=" AND folder=?";args=new String[]{kind,q,folder};}
        try(Cursor c=d.rawQuery("SELECT count(*) FROM entries WHERE "+where,args)){c.moveToFirst();total=c.getInt(0);}
        int off=Math.max(0,Math.min(MAX_CLIPS,offset));
        try(Cursor c=d.rawQuery("SELECT id,title,substr(body,1,240),source,units,pinned,updated,folder,color FROM entries WHERE "+where+" ORDER BY pinned DESC,updated DESC,id DESC LIMIT 31 OFFSET "+off,args)){
            while(c.moveToNext()){if(rows.length()==PAGE){more=true;break;}rows.put(json(c));}
        }
        return new JSONObject().put("rows",rows).put("total",total).put("more",more).toString();
    }
    synchronized JSONObject entry(long id)throws JSONException{
        try(Cursor c=getReadableDatabase().rawQuery("SELECT id,title,body,source,units,pinned,updated,folder,color,kind FROM entries WHERE id=?",new String[]{Long.toString(id)})){
            if(!c.moveToFirst())return null;return json(c).put("kind",c.getString(9));
        }
    }
    synchronized String folders()throws JSONException{
        JSONArray arr=new JSONArray();
        try(Cursor c=getReadableDatabase().rawQuery("SELECT DISTINCT folder FROM entries WHERE kind='note' AND folder<>'' ORDER BY folder COLLATE NOCASE",null)){while(c.moveToNext())arr.put(c.getString(0));}
        return arr.toString();
    }
    synchronized void exportBackup(OutputStream stream)throws Exception{
        SQLiteDatabase d=getReadableDatabase();
        d.beginTransaction();
        try(JsonWriter out=new JsonWriter(new BufferedWriter(new OutputStreamWriter(stream,StandardCharsets.UTF_8)))){
            out.beginObject().name("format").value("hub-assistant-history-v1").name("entries").beginArray();
            try(Cursor c=d.rawQuery("SELECT title,body,source,pinned,updated,folder,color,kind FROM entries ORDER BY id",null)){
                while(c.moveToNext()){
                    out.beginObject().name("kind").value(c.getString(7)).name("title").value(c.getString(0)).name("text").value(c.getString(1)).name("source").value(c.getString(2)).name("pinned").value(c.getInt(3)!=0).name("time").value(c.getLong(4)).name("folder").value(c.getString(5)).name("color").value(c.getInt(6)).endObject();
                }
            }
            out.endArray().endObject();d.setTransactionSuccessful();
        }finally{d.endTransaction();}
    }
    synchronized void importBackup(InputStream stream)throws Exception{
        SQLiteDatabase d=getWritableDatabase();d.beginTransaction();
        try(JsonReader in=new JsonReader(new BufferedReader(new InputStreamReader(new BoundedInput(stream,220_000_000L),StandardCharsets.UTF_8)))){
            in.beginObject();if(!in.nextName().equals("format")||!in.nextString().equals("hub-assistant-history-v1"))throw new IOException("format");
            if(!in.nextName().equals("entries"))throw new IOException("entries");
            in.beginArray();int count=0;long units=0;
            while(in.hasNext()){
                if(++count>MAX_CLIPS+MAX_NOTES)throw new IOException("count");
                String kind="",title="",body=null,source="import",folder="";boolean pinned=false;long time=System.currentTimeMillis();int color=0;
                in.beginObject();
                while(in.hasNext()){
                    switch(in.nextName()){
                        case "kind":kind=in.nextString();break;
                        case "title":title=in.nextString();break;
                        case "text":body=in.nextString();break;
                        case "source":source=in.nextString();break;
                        case "pinned":pinned=in.nextBoolean();break;
                        case "time":time=in.nextLong();break;
                        case "folder":folder=in.nextString();break;
                        case "color":color=in.nextInt();break;
                        default:throw new IOException("unknown field");
                    }
                }
                in.endObject();
                if(!validText(body)||title.length()>100||folder.length()>80||color<0||color>3||(!kind.equals("clip")&&!kind.equals("note")))throw new IOException("entry");
                units+=body.length();if(units>MAX_UNITS)throw new IOException("size");
                if(!source.equals("editor")&&!source.equals("note")&&!source.equals("import")&&!source.equals("history"))source="import";
                String selection=kind.equals("clip")?"kind='clip' AND digest=?":"kind='note' AND title=? AND body=? AND folder=?";
                String[] args=kind.equals("clip")?new String[]{hash(body)}:new String[]{title,body,folder};
                boolean existing=false;
                try(Cursor c=d.query("entries",new String[]{"id","body","pinned"},selection,args,null,null,null,"1")){
                    if(c.moveToFirst()){if(!body.equals(c.getString(1)))throw new IOException("digest");existing=true;if(pinned&&c.getInt(2)==0){ContentValues pin=new ContentValues();pin.put("pinned",1);d.update("entries",pin,"id=?",new String[]{Long.toString(c.getLong(0))});}}
                }
                if(existing)continue;
                if(!room(d,kind,0,body.length(),true))throw new IOException("quota");
                ContentValues v=values(kind,title,body,source);v.put("folder",kind.equals("note")?folder:"");v.put("color",kind.equals("note")?color:0);v.put("pinned",pinned?1:0);
                v.put("updated",Math.max(0,Math.min(time,System.currentTimeMillis())));v.put("search_key",(title+"\n"+folder+"\n"+body).toLowerCase(Locale.ROOT));d.insertOrThrow("entries",null,v);
            }
            in.endArray();in.endObject();if(in.peek()!=android.util.JsonToken.END_DOCUMENT)throw new IOException("trailing data");
            d.setTransactionSuccessful();
        }finally{d.endTransaction();}
    }
    private static final class BoundedInput extends FilterInputStream{
        private long remaining;
        BoundedInput(InputStream in,long limit){super(in);remaining=limit;}
        @Override public int read()throws IOException{int b=super.read();if(b!=-1&&--remaining<0)throw new IOException("too large");return b;}
        @Override public int read(byte[] b,int off,int len)throws IOException{int n=super.read(b,off,len);if(n>0&&(remaining-=n)<0)throw new IOException("too large");return n;}
    }
    synchronized boolean pin(long id,boolean pinned){ContentValues v=new ContentValues();v.put("pinned",pinned?1:0);return getWritableDatabase().update("entries",v,"id=?",new String[]{Long.toString(id)})==1;}
    synchronized boolean delete(long id){return getWritableDatabase().delete("entries","id=?",new String[]{Long.toString(id)})==1;}
}
