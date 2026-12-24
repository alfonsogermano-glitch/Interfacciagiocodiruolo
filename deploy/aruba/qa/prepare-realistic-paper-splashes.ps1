param([Parameter(Mandatory=$true)][string]$Atlas)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
public static class RealPaperSplashes {
 public static string[] Extract(string path) {
  var encoded=new string[8];
  using(var atlas=new Bitmap(path)) {
   int cellW=atlas.Width/4,cellH=atlas.Height/2;
   for(int row=0;row<2;row++)for(int col=0;col<4;col++){
    int left=cellW,top=cellH,right=0,bottom=0;
    for(int y=0;y<cellH;y++)for(int x=0;x<cellW;x++){
     var p=atlas.GetPixel(col*cellW+x,row*cellH+y);
     if(Math.Min(p.R,Math.Min(p.G,p.B))<230){
      left=Math.Min(left,x);top=Math.Min(top,y);right=Math.Max(right,x);bottom=Math.Max(bottom,y);
     }
    }
    if(right<=left||bottom<=top)throw new Exception("Empty atlas cell");
    left=Math.Max(0,left-3);top=Math.Max(0,top-3);
    right=Math.Min(cellW-1,right+3);bottom=Math.Min(cellH-1,bottom+3);
    using(var stamp=new Bitmap(right-left+1,bottom-top+1,PixelFormat.Format32bppArgb)){
     for(int y=top;y<=bottom;y++)for(int x=left;x<=right;x++){
      var p=atlas.GetPixel(col*cellW+x,row*cellH+y);
      double density=1-Math.Min(p.R,Math.Min(p.G,p.B))/255.0;
      double alpha=density<.025?0:Math.Pow(density,.9);
      var color=row==0?Color.FromArgb((int)(255*alpha),24,20,17):Color.FromArgb((int)(255*alpha),128,14,8);
      stamp.SetPixel(x-left,y-top,color);
     }
     using(var stream=new MemoryStream()){
      stamp.Save(stream,ImageFormat.Png);
      encoded[row*4+col]=Convert.ToBase64String(stream.ToArray());
     }
    }
   }
  }
  return encoded;
 }
}
'@
$out=Join-Path $PWD '.local/home-paper-comparison/media'
$stamps=[RealPaperSplashes]::Extract((Resolve-Path $Atlas).Path)
$config=Get-Content (Join-Path $out 'splatter-positions.json') -Raw | ConvertFrom-Json
foreach($card in $config){
 $parts=@()
 foreach($spot in $card.spots){
  $stamp=$stamps[[int]$spot.stamp]
  $w=[double]$spot.radius*2.9
  $h=[double]$spot.radius*2.1
  $x=[double]$spot.x-$w/2
  $y=[double]$spot.y-$h/2
  $format=[System.Globalization.CultureInfo]::InvariantCulture
  $parts+=('<image href="data:image/png;base64,'+$stamp+'" x="'+$x.ToString($format)+'" y="'+$y.ToString($format)+'" width="'+$w.ToString($format)+'" height="'+$h.ToString($format)+'" preserveAspectRatio="xMidYMid meet" transform="rotate('+$spot.angle+' '+$spot.x.ToString($format)+' '+$spot.y.ToString($format)+')"/>')
 }
 $svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 162" preserveAspectRatio="none">'+($parts -join '')+'</svg>'
 [System.IO.File]::WriteAllText((Join-Path $out ('card-splashes-'+$card.card+'.svg')),$svg,[System.Text.UTF8Encoding]::new($false))
}
Write-Output 'REALISTIC_PAPER_SPLASHES_READY: same five locations and colors; scanned-style textures'
