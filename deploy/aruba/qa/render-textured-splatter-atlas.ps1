$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
public static class TexturedSplatterAtlas {
 const int N=320;
 static double Clamp(double x){return Math.Max(0,Math.Min(1,x));}
 static double Hash(int x,int y,int seed){
  unchecked{uint a=(uint)(x*374761393+y*668265263+seed*1274126177);a=(a^(a>>13))*1274126177;return (a^(a>>16))/(double)uint.MaxValue;}
 }
 static void Drop(float[] field,double cx,double cy,double rx,double ry,double angle,double opacity,int seed){
  int range=(int)Math.Ceiling(Math.Max(rx,ry)*1.6+3);
  double cs=Math.Cos(angle),sn=Math.Sin(angle);
  for(int y=Math.Max(0,(int)cy-range);y<Math.Min(N,(int)cy+range+1);y++)
   for(int x=Math.Max(0,(int)cx-range);x<Math.Min(N,(int)cx+range+1);x++){
    double dx=x-cx,dy=y-cy,u=(dx*cs+dy*sn)/rx,v=(-dx*sn+dy*cs)/ry;
    double polar=Math.Atan2(v,u);
    double ragged=1+.1*Math.Sin(polar*7+seed)+.065*Math.Sin(polar*13+seed*.3)+.045*(Hash(x/2,y/2,seed)-.5);
    double d=Math.Sqrt(u*u+v*v)/ragged;
    // Soft absorption fringe, stronger uneven deposits, and tiny paper pores.
    double wet=Clamp((1-d)*Math.Min(rx,ry)*1.7+.45);
    double soaked=Clamp((1.22-d)*Math.Min(rx,ry)*.7)*.18;
    double grain=.70+.30*Hash(x,y,seed);
    double fiber=Hash(x/2,y/3,seed+7)>.91?.28:1;
    double alpha=Clamp((wet*.88+soaked)*opacity*grain*fiber);
    int i=y*N+x;field[i]=(float)(1-(1-field[i])*(1-alpha));
   }
 }
 public static void Render(string path){
  using(var atlas=new Bitmap(N*4,N*2,PixelFormat.Format32bppArgb)){
   for(int row=0;row<2;row++)for(int col=0;col<4;col++){
    var random=new Random(7109+col*313+row*2707);var field=new float[N*N];
    double direction=random.NextDouble()*Math.PI*2;
    // Uneven small impact deposits; deliberately no single large center.
    for(int k=0;k<15;k++){
     double a=random.NextDouble()*Math.PI*2,d=random.NextDouble()*14;
     Drop(field,160+Math.Cos(a)*d,160+Math.Sin(a)*d,2+random.NextDouble()*5,2+random.NextDouble()*5,a,.6+random.NextDouble()*.4,k+col*91);
    }
    // Narrow, tapering directional ejecta.
    for(int k=0;k<11;k++){
     double a=direction+random.NextDouble()*Math.PI*2;
     double length=18+random.NextDouble()*40,width=.6+random.NextDouble()*1.1;
     for(double t=4;t<length;t+=.9){
      double bend=Math.Sin(t/length*Math.PI)*(random.NextDouble()-.5)*2;
      Drop(field,160+Math.Cos(a)*t-Math.Sin(a)*bend,160+Math.Sin(a)*t+Math.Cos(a)*bend,width*(1-t/length)+.35,.8,a,.45+random.NextDouble()*.35,k*47+col);
     }
    }
    // Ballistic droplets, elongated along their direction of travel.
    for(int k=0;k<200;k++){
     double a=random.NextDouble()*Math.PI*2;
     double d=12+Math.Pow(random.NextDouble(),.8)*100;
     double radius=.45+Math.Pow(random.NextDouble(),3)*2.8;
     double stretch=1+random.NextDouble()*1.6;
     Drop(field,160+Math.Cos(a)*d,160+Math.Sin(a)*d*.78,radius*stretch,radius,a,.6+random.NextDouble()*.4,k+381+col*11);
    }
    for(int k=0;k<13;k++){
     double a=random.NextDouble()*Math.PI*2,d=18+random.NextDouble()*45;
     Drop(field,160+Math.Cos(a)*d,160+Math.Sin(a)*d,2+random.NextDouble()*4,1.3+random.NextDouble()*2.2,a,.7+random.NextDouble()*.3,k+710);
    }
    for(int y=0;y<N;y++)for(int x=0;x<N;x++){
     double a=field[y*N+x];
     int r=row==0?24:128,g=row==0?20:14,b=row==0?17:8;
     atlas.SetPixel(col*N+x,row*N+y,Color.FromArgb(255,(int)(255*(1-a)+r*a),(int)(255*(1-a)+g*a),(int)(255*(1-a)+b*a)));
    }
   }
   atlas.Save(path,ImageFormat.Png);
  }
 }
}
'@
[TexturedSplatterAtlas]::Render((Join-Path $PWD '.local/home-paper-comparison/textured-splatter-atlas.png'))
Write-Output 'TEXTURED_SPLATTER_ATLAS_READY'
