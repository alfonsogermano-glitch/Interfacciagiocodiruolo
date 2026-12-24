param(
 [Parameter(Mandatory=$true)][string]$Source,
 [Parameter(Mandatory=$true)][string]$Output
)
# Remove the white photographic surround. CSS cover crops this source further
# to each card's aspect ratio without distorting the notebook.
Add-Type -AssemblyName System.Drawing
$image=[Drawing.Bitmap]::new($Source)
try {
 if($image.Width -ne 980 -or $image.Height -ne 980){
  throw "Unexpected source dimensions: $($image.Width)x$($image.Height)"
 }
 # Cut inside the spine and the paper edge so the white studio backdrop
 # cannot appear at either side when CSS cover fills the information panel.
 $crop=[Drawing.Rectangle]::new(145,82,720,810)
 $canvas=[Drawing.Bitmap]::new($crop.Width,$crop.Height)
 try {
  $graphics=[Drawing.Graphics]::FromImage($canvas)
  try {
   $graphics.DrawImage($image,[Drawing.Rectangle]::new(0,0,$crop.Width,$crop.Height),
    $crop,[Drawing.GraphicsUnit]::Pixel)
  }finally{$graphics.Dispose()}
  # The irregular outer edge leaves a few white studio pixels in some rows.
  # Continue the last page-edge color over those pixels instead of flattening
  # or stretching the entire photo.
  for($y=0;$y -lt $canvas.Height;$y++){
   $x=$canvas.Width-1
   while($x -ge $canvas.Width-20){
    $color=$canvas.GetPixel($x,$y)
    if($color.R -le 225 -or $color.G -le 225 -or $color.B -le 225){break}
    $x--
   }
   if($x -lt $canvas.Width-1){
    $edge=$canvas.GetPixel($x,$y)
    for($fill=$x+1;$fill -lt $canvas.Width;$fill++){$canvas.SetPixel($fill,$y,$edge)}
   }
   # A narrow pale halo from JPEG antialiasing can remain even when it is
   # below the white threshold. Extend the actual page-edge tone through it.
   $pageEdge=$canvas.GetPixel($canvas.Width-8,$y)
   for($fill=$canvas.Width-6;$fill -lt $canvas.Width;$fill++){
    $canvas.SetPixel($fill,$y,$pageEdge)
   }
  }
  $folder=[IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($Output))
  [IO.Directory]::CreateDirectory($folder) | Out-Null
  $canvas.Save($Output,[Drawing.Imaging.ImageFormat]::Jpeg)
 }finally{$canvas.Dispose()}
}finally{$image.Dispose()}
