$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
public static class UserPaperStains {
 public static void Export(string input,string output,int x,int y,int w,int h,string kind){
  using(var source=new Bitmap(input))
  using(var layer=new Bitmap(w,h,PixelFormat.Format32bppArgb)){
   int left=w,top=h,right=0,bottom=0;
   for(int py=0;py<h;py++)for(int px=0;px<w;px++){
    var p=source.GetPixel(x+px,y+py);Color result;
    if(kind=="coffee")result=p;
    else{
     double a;
     if(kind=="blood"){
      double red=Math.Max(0,p.R-Math.Max(p.G,p.B));
      a=red<12?0:Math.Min(1,red/190.0)*p.A/255.0;
     }else{
      double density=1-(.2126*p.R+.7152*p.G+.0722*p.B)/255.0;
      a=density<.025?0:density;
     }
     result=Color.FromArgb((int)(255*a),kind=="blood"?128:24,kind=="blood"?14:20,kind=="blood"?8:17);
    }
    layer.SetPixel(px,py,result);
    if(result.A>5){left=Math.Min(left,px);top=Math.Min(top,py);right=Math.Max(right,px);bottom=Math.Max(bottom,py);}
   }
   if(right<=left||bottom<=top)throw new Exception("Empty stain crop");
   left=Math.Max(0,left-2);top=Math.Max(0,top-2);right=Math.Min(w-1,right+2);bottom=Math.Min(h-1,bottom+2);
   int cw=right-left+1,ch=bottom-top+1;double scale=Math.Min(1,420.0/Math.Max(cw,ch));
   using(var target=new Bitmap(Math.Max(1,(int)(cw*scale)),Math.Max(1,(int)(ch*scale)),PixelFormat.Format32bppArgb)){
    using(var g=Graphics.FromImage(target)){
     g.InterpolationMode=InterpolationMode.HighQualityBicubic;
     g.DrawImage(layer,new Rectangle(0,0,target.Width,target.Height),new Rectangle(left,top,cw,ch),GraphicsUnit.Pixel);
    }
    target.Save(output,ImageFormat.Png);
   }
  }
 }
}
'@
$source='C:\Users\Alfonso\Desktop\Nuova cartella'
$out=Join-Path $PWD '.local/home-paper-comparison/media'
$regions=@(
 @(2,0,180,158),@(210,34,105,100),@(345,40,90,95),
 @(88,203,70,69),@(220,179,93,110),@(325,183,120,110),
 @(23,326,103,112),@(180,306,143,141),@(376,345,60,78)
)
for($i=0;$i -lt $regions.Count;$i++){
 $r=$regions[$i]
 [UserPaperStains]::Export((Join-Path $source 'download7.jpg'),(Join-Path $out ('blood-'+($i+1).ToString('00')+'.png')),$r[0],$r[1],$r[2],$r[3],'blood')
}
[UserPaperStains]::Export((Join-Path $source 'download2.png'),(Join-Path $out 'blood-10.png'),0,0,360,360,'blood')
[UserPaperStains]::Export((Join-Path $source 'download4.jpg'),(Join-Path $out 'ink-01.png'),0,0,579,360,'ink')
[UserPaperStains]::Export((Join-Path $source 'download6.jpg'),(Join-Path $out 'ink-02.png'),0,0,641,477,'ink')
[UserPaperStains]::Export((Join-Path $source 'download3.png'),(Join-Path $out 'coffee-ring.png'),0,0,955,931,'coffee')
Write-Output 'USER_PAPER_STAINS_READY: 10 blood crops, 2 ink textures, original coffee ring; originals unchanged'
