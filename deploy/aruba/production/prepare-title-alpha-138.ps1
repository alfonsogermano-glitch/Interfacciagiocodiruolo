$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
public static class TitleAlpha138 {
 public static void Convert(string input,string output) {
  using(var source=new Bitmap(input))
  using(var target=new Bitmap(source.Width,source.Height,PixelFormat.Format32bppArgb)) {
   for(int y=0;y<source.Height;y++) for(int x=0;x<source.Width;x++) {
    var p=source.GetPixel(x,y);
    int alpha=(int)Math.Min(p.A,Math.Round((.2126*p.R+.7152*p.G+.0722*p.B)*4));
    target.SetPixel(x,y,Color.FromArgb(alpha,p.R,p.G,p.B));
   }
   target.Save(output,ImageFormat.Png);
  }
 }
}
'@
$out=Join-Path $PWD 'deploy/aruba/production/title-media-138'
New-Item -ItemType Directory -Force $out | Out-Null
foreach($name in @('main','sub')){
 [TitleAlpha138]::Convert((Join-Path $PWD "public/title-$name.png"),(Join-Path $out "title-$name-gold-138.png"))
}
Write-Output 'TITLE_ALPHA_138_READY: derived copies; originals unchanged'
