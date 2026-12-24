$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
public static class CardKeepsakes {
 static Bitmap Export(Bitmap source, Rectangle area, string kind){
  int left=area.Width,top=area.Height,right=0,bottom=0;
  var layer=new Bitmap(area.Width,area.Height,PixelFormat.Format32bppArgb);
  for(int py=0;py<area.Height;py++)for(int px=0;px<area.Width;px++){
   var p=source.GetPixel(area.X+px,area.Y+py);
   double a;
   if(kind=="paperclip"){
    double d=255-Math.Min(p.R,Math.Min(p.G,p.B));
    a=d<12?0:Math.Min(1,Math.Pow(d/255.0,0.6));
   }else{
    double lum=.2126*p.R+.7152*p.G+.0722*p.B;
    a=lum>238?0:Math.Min(1,(255-lum)/255.0*1.9);
   }
   var result=Color.FromArgb((int)(255*a),p.R,p.G,p.B);
   layer.SetPixel(px,py,result);
   if(result.A>8){left=Math.Min(left,px);top=Math.Min(top,py);right=Math.Max(right,px);bottom=Math.Max(bottom,py);}
  }
  if(right<=left||bottom<=top)throw new Exception("Empty keepsake crop");
  left=Math.Max(0,left-3);top=Math.Max(0,top-3);right=Math.Min(area.Width-1,right+3);bottom=Math.Min(area.Height-1,bottom+3);
  int cw=right-left+1,ch=bottom-top+1;
  double scale=Math.Min(1,(kind=="paperclip"?260.0:150.0)/Math.Max(cw,ch));
  var target=new Bitmap(Math.Max(1,(int)(cw*scale)),Math.Max(1,(int)(ch*scale)),PixelFormat.Format32bppArgb);
  using(var g=Graphics.FromImage(target)){
   g.InterpolationMode=InterpolationMode.HighQualityBicubic;
   g.DrawImage(layer,new Rectangle(0,0,target.Width,target.Height),new Rectangle(left,top,cw,ch),GraphicsUnit.Pixel);
  }
  return target;
 }
 public static void Paperclip(string input,string output){
  using(var source=new Bitmap(input))
  using(var target=Export(source,new Rectangle(0,0,source.Width,source.Height),"paperclip"))
   target.Save(output,ImageFormat.Png);
 }
 public static void Fingerprint(string input,string output,int cellX,int cellY,int cellW,int cellH){
  using(var source=new Bitmap(input))
  using(var target=Export(source,new Rectangle(cellX,cellY,cellW,cellH),"fingerprint"))
   target.Save(output,ImageFormat.Png);
 }
}
'@
$source='C:\Users\Alfonso\Desktop\Nuova cartella'
$out=Join-Path $PWD '.local/home-paper-comparison/media'
[CardKeepsakes]::Paperclip((Join-Path $source 'graffetta.jpg'),(Join-Path $out 'paperclip.png'))
[CardKeepsakes]::Fingerprint((Join-Path $source 'impronte digitali.jpg'),(Join-Path $out 'fingerprint.png'),0,0,118,158)
Write-Output 'CARD_KEEPSAKES_READY: paperclip + one fingerprint, originals unchanged'
