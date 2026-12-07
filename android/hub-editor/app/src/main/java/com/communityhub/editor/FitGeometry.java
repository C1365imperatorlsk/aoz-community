package com.communityhub.editor;
final class FitGeometry {
    static int fit(int limit,int content,int header,int minimum){
        int cap=Math.max(1,limit);if(content<0)return cap;
        long total=(long)Math.max(0,content)+Math.max(0,header);
        return (int)Math.min(cap,Math.max(Math.min(cap,Math.max(1,minimum)),total));
    }
}
