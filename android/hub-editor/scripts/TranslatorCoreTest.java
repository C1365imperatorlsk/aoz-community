package app.communityhub.translator;
import java.util.*;
public final class TranslatorCoreTest {
 static int checks=0;
 static void eq(Object a,Object b){checks++;if(!Objects.equals(a,b))throw new AssertionError(a+" != "+b);}
 static void rejects(Runnable w){checks++;try{w.run();throw new AssertionError("accepted corrupted output");}catch(IllegalArgumentException ok){}}
 public static void main(String[] args){
  eq(TranslatorCore.TAGS.length,20);eq(new HashSet<>(List.of(TranslatorCore.TAGS)).size(),20);
  eq(TranslatorCore.uiTag("zh"),"zh-Hant");eq(TranslatorCore.detectedTag("zh",false,false),"zh");
  eq(TranslatorCore.detectedTag("zh",true,false),"zh-Hans");eq(TranslatorCore.detectedTag("zh",false,true),"zh-Hant");
  eq(TranslatorCore.detectedTag("zh",true,true),"zh");eq(TranslatorCore.detectedTag("en",true,false),"en");
  eq(TranslatorCore.targetName("zh-Hans"),"Simplified Chinese");
  eq(TranslatorCore.targetName("zh-Hant"),"Traditional Chinese");
  eq(TranslatorCore.expandUnit("7.8亿"),"780000000");
  eq(TranslatorCore.expandUnit("1.25萬"),"12500");
  eq(TranslatorCore.expandUnit("1,300"),"1,300");
  var masked=TranslatorCore.mask("В 19:30 к X:123 Y:456, [ABC]Player_01, сила 7.8亿");
  eq(masked.map.size(),1);eq(masked.fields.size(),3);
  eq(masked.restore(masked.text,"ru"),"В 19:30 к X:123 Y:456, [ABC]Player_01, сила 780000000");
  var marks=new ArrayList<>(masked.map.keySet());
  rejects(()->masked.restore(masked.text.replace("19:30","19:40"),"ru"));
  rejects(()->masked.restore(masked.text+" "+marks.get(0),"ru"));
  rejects(()->masked.restore(masked.text+" 999","ru"));
  eq(TranslatorCore.mask("@Zom_Bro send 15%").map.size(),1);
  eq(TranslatorCore.mask("At 19:30 to X:123 Y:456").restore("To X:123, Y:456 at 19:30","en"),"To X:123 Y:456 at 19:30");
  var noMarks=TranslatorCore.mask("hello");eq(noMarks.restore("привет","ru"),"привет");
  rejects(()->noMarks.restore("","ru"));rejects(()->noMarks.restore("<｜hy_Assistant｜>","ru"));
  System.out.println("Packaged translator Java core checks passed: "+checks);
 }
}