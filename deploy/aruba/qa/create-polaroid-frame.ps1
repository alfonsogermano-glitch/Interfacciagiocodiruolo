param(
 [Parameter(Mandatory=$true)][string]$Source,
 [Parameter(Mandatory=$true)][string]$Output,
 [string]$TexturedOutput
)
# Coordinates measured on the supplied 1263x1498 image. Retain the dark
# 3px inner edge; remove the checkerboard margin and expose the portrait area.
Add-Type -AssemblyName System.Drawing
$sourceImage=[Drawing.Bitmap]::new($Source)
try {
 if($sourceImage.Width -ne 1263 -or $sourceImage.Height -ne 1498){
  throw "Unexpected source dimensions: $($sourceImage.Width)x$($sourceImage.Height)"
 }
 $canvas=[Drawing.Bitmap]::new(1149,1393,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
 try {
  $graphics=[Drawing.Graphics]::FromImage($canvas)
  try {
   $graphics.CompositingMode=[Drawing.Drawing2D.CompositingMode]::SourceCopy
   $graphics.DrawImage($sourceImage,[Drawing.Rectangle]::new(0,0,1149,1393),
    [Drawing.Rectangle]::new(55,59,1149,1393),[Drawing.GraphicsUnit]::Pixel)
   if($TexturedOutput){
    $folder=[IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($TexturedOutput))
    [IO.Directory]::CreateDirectory($folder) | Out-Null
    $canvas.Save($TexturedOutput,[Drawing.Imaging.ImageFormat]::Png)
   }
   $graphics.FillRectangle([Drawing.Brushes]::Transparent,90,109,977,1030)
  }finally{$graphics.Dispose()}
  $folder=[IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($Output))
  [IO.Directory]::CreateDirectory($folder) | Out-Null
  $canvas.Save($Output,[Drawing.Imaging.ImageFormat]::Png)
 }finally{$canvas.Dispose()}
}finally{$sourceImage.Dispose()}
