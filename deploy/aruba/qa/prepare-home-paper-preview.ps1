$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
public static class PaperPreviewAlpha {
 public static void Convert(string input,string output) {
  using(var source=new Bitmap(input)) {
   int w=source.Width,h=source.Height,n=w*h;
   var pixels=new Color[n];var background=new bool[n];var queue=new int[n];
   for(int y=0;y<h;y++)for(int x=0;x<w;x++)pixels[y*w+x]=source.GetPixel(x,y);
   int head=0,tail=0;
   Action<int> visit=i=>{
    if(background[i])return;
    var p=pixels[i];int lo=Math.Min(p.R,Math.Min(p.G,p.B)),hi=Math.Max(p.R,Math.Max(p.G,p.B));
    if(lo<225||hi-lo>25)return;
    background[i]=true;queue[tail++]=i;
   };
   for(int x=0;x<w;x++){visit(x);visit((h-1)*w+x);}
   for(int y=0;y<h;y++){visit(y*w);visit(y*w+w-1);}
   while(head<tail){
    int i=queue[head++],x=i%w,y=i/w;
    if(x>0)visit(i-1);if(x<w-1)visit(i+1);if(y>0)visit(i-w);if(y<h-1)visit(i+w);
   }
   // Remove enclosed white islands too, not only white connected to the outside.
   for(int i=0;i<n;i++){
    var p=pixels[i];int lo=Math.Min(p.R,Math.Min(p.G,p.B)),hi=Math.Max(p.R,Math.Max(p.G,p.B));
    if(lo>=225&&hi-lo<=30)background[i]=true;
   }
   int left=w,top=h,right=0,bottom=0;
   for(int y=0;y<h;y++)for(int x=0;x<w;x++)if(!background[y*w+x]){
    left=Math.Min(left,x);top=Math.Min(top,y);right=Math.Max(right,x);bottom=Math.Max(bottom,y);
   }
   using(var target=new Bitmap(right-left+1,bottom-top+1,PixelFormat.Format32bppArgb)){
    for(int y=top;y<=bottom;y++)for(int x=left;x<=right;x++){
     var p=pixels[y*w+x];
     if(background[y*w+x]){target.SetPixel(x-left,y-top,Color.Transparent);continue;}
     bool edge=false;
     for(int dy=-2;dy<=2&&!edge;dy++)for(int dx=-2;dx<=2;dx++){
      int nx=x+dx,ny=y+dy;
      if(nx>=0&&nx<w&&ny>=0&&ny<h&&background[ny*w+nx]){edge=true;break;}
     }
     int lo=Math.Min(p.R,Math.Min(p.G,p.B));
     if(edge&&lo>160){
      double a=Math.Min(1.0,(255.0-lo)/90.0);
      if(a<=.01){target.SetPixel(x-left,y-top,Color.Transparent);continue;}
      // Remove the original white matte from anti-aliased edge RGB.
      int r=(int)Math.Max(0,Math.Min(255,(p.R-255*(1-a))/a));
      int g=(int)Math.Max(0,Math.Min(255,(p.G-255*(1-a))/a));
      int b=(int)Math.Max(0,Math.Min(255,(p.B-255*(1-a))/a));
      p=Color.FromArgb((int)(255*a),r,g,b);
     }
     target.SetPixel(x-left,y-top,p);
    }
    target.Save(output,ImageFormat.Png);
   }
  }
 }
}
'@
$out=Join-Path $PWD '.local/home-paper-comparison/media'
New-Item -ItemType Directory -Force $out | Out-Null
[PaperPreviewAlpha]::Convert('C:\Users\Alfonso\Downloads\old-paper-sheet-vector.jpg',(Join-Path $out 'paper-rings.png'))
[PaperPreviewAlpha]::Convert('C:\Users\Alfonso\Downloads\vintage-old-paper-note-vector.jpg',(Join-Path $out 'paper-torn.png'))
Write-Output 'PAPER_PREVIEW_IMAGES_READY: white exterior removed; source files unchanged'
