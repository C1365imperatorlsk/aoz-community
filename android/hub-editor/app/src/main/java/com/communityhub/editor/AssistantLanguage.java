package com.communityhub.editor;
import android.content.*;
import android.content.res.Configuration;
import java.util.*;
final class AssistantLanguage {
 private static final Set<String> LANGS=new HashSet<>(Arrays.asList("ru","en","es","vi","ar","zh","hr","it","pt","de","nl","fr","zh-hans","ja","ko","th","tr","pl","ms","id"));
 static String code(Context c){String saved=c.getSharedPreferences("assistantUI",0).getString("language","");if(LANGS.contains(saved))return saved;
 String tag=c.getResources().getConfiguration().getLocales().get(0).toLanguageTag().toLowerCase(Locale.ROOT);
 if(tag.startsWith("zh"))return tag.matches(".*(hans|cn|sg|my).*")?"zh-hans":"zh";
 String base=tag.split("-")[0];if(base.equals("in"))base="id";return LANGS.contains(base)?base:"en";
 }
 static boolean set(Context c,String code){if(!LANGS.contains(code))return false;c.getSharedPreferences("assistantUI",0).edit().putString("language",code).apply();return true;}
 static Context context(Context c){String code=code(c);String tag=code.equals("zh")?"zh-Hant":code.equals("zh-hans")?"zh-Hans":code.equals("pt")?"pt-BR":code;Configuration config=new Configuration(c.getResources().getConfiguration());Locale loc=Locale.forLanguageTag(tag);config.setLocale(loc);config.setLayoutDirection(loc);return c.createConfigurationContext(config);}
}
