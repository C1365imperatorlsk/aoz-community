package com.communityhub.editor;
public class PinchGeometryTest {
    static void eq(int a,int b){if(a!=b)throw new AssertionError(a+" != "+b);}
    public static void main(String[]args){
        PinchGeometry.Rect r=PinchGeometry.resize(100,200,400,300,300,350,100,150,200,150,900,800,1000,1200);
        eq(r.w,600);eq(r.h,450);eq(r.x,0);eq(r.y,125);
        r=PinchGeometry.resize(100,200,400,300,300,350,100,50,250,200,900,800,1000,1200);
        eq(r.w,267);eq(r.h,200);eq(r.x,167);eq(r.y,250);
        r=PinchGeometry.resize(0,0,400,300,200,150,100,1000,250,200,500,700,510,720);
        eq(r.w,500);eq(r.h,375);eq(r.x,0);eq(r.y,0);
        r=PinchGeometry.resize(30,40,400,300,230,190,0,100,200,150,900,800,1000,1200);
        eq(r.w,400);eq(r.h,300);eq(r.x,30);eq(r.y,40);
        int count=4;
        for(int i=1;i<=1000;i++){
            float span=i*.5f; r=PinchGeometry.resize(300,500,400,300,600,700,100,span,250,200,850,900,900,1000);
            if(r.w<250||r.w>850||r.h<200||r.h>900||r.x<0||r.y<0||r.x+r.w>900||r.y+r.h>1000)throw new AssertionError("bounds");
            count++;
        }
        System.out.println("Pinch geometry scenarios passed: "+count);
    }
}
