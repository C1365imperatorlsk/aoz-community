package com.communityhub.editor;
final class PinchGeometry {
    static final class Rect { final int x,y,w,h;Rect(int x,int y,int w,int h){this.x=x;this.y=y;this.w=w;this.h=h;} }
    static int clamp(int n,int min,int max){return Math.max(min,Math.min(max,n));}
    static Rect resize(int x,int y,int w,int h,float anchorX,float anchorY,float initialSpan,float span,int minW,int minH,int maxW,int maxH,int screenW,int screenH){
        float scale=initialSpan>=1&&Float.isFinite(span)?Math.max(.05f,span/initialSpan):1f;
        // Scale both axes, but let the other axis keep growing when one hits its limit.
        int nw=clamp(Math.round(w*scale),minW,maxW),nh=clamp(Math.round(h*scale),minH,maxH);
        float fx=(anchorX-x)/w,fy=(anchorY-y)/h;
        int nx=clamp(Math.round(anchorX-fx*nw),0,Math.max(0,screenW-nw)),ny=clamp(Math.round(anchorY-fy*nh),0,Math.max(0,screenH-nh));
        return new Rect(nx,ny,nw,nh);
    }
}
