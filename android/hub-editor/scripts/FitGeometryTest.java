package com.communityhub.editor;
public class FitGeometryTest {
 static void eq(int a,int b){if(a!=b)throw new AssertionError(a+" != "+b);}
 public static void main(String[] args){eq(FitGeometry.fit(700,150,42,102),192);eq(FitGeometry.fit(700,1000,42,102),700);eq(FitGeometry.fit(700,1,42,102),102);eq(FitGeometry.fit(700,-1,42,102),700);eq(FitGeometry.fit(70,1,42,102),70);eq(FitGeometry.fit(500,Integer.MAX_VALUE,42,102),500);
 int n=6;for(int limit=100;limit<=1000;limit+=10)for(int content=0;content<=1500;content+=10){int x=FitGeometry.fit(limit,content,42,102);if(x>limit||x<Math.min(102,limit)||x!=Math.min(limit,Math.max(102,content+42)))throw new AssertionError("fit");n++;}
 System.out.println("Auto-fit geometry scenarios passed: "+n);}
}
