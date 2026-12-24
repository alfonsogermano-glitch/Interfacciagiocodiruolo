param(
  [Parameter(Mandatory=$true)][string]$Source,
  [Parameter(Mandatory=$true)][string]$Output
)
# The source PNG has a baked checkerboard. Remove near-neutral light pixels,
# including the grey squares inside the glass, while retaining the bronze rim.
Add-Type -AssemblyName System.Drawing
$image=[Drawing.Bitmap]::new($Source)
try {
  if($image.Width -ne 722 -or $image.Height -ne 488){
    throw "Unexpected source dimensions: $($image.Width)x$($image.Height)"
  }
  $result=[Drawing.Bitmap]::new($image.Width,$image.Height,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
  try {
    for($y=0;$y -lt $image.Height;$y++){
      for($x=0;$x -lt $image.Width;$x++){
        $c=$image.GetPixel($x,$y)
        $chroma=[Math]::Max($c.R,[Math]::Max($c.G,$c.B))-[Math]::Min($c.R,[Math]::Min($c.G,$c.B))
        $light=[Math]::Min($c.R,[Math]::Min($c.G,$c.B))
        # Soft transition at the metal edges rather than an opaque white halo.
        $alpha=if($light -ge 185 -and $chroma -lt 24){
          [int][Math]::Round(255*[Math]::Min(1.0,$chroma/24.0))
        }else{255}
        $result.SetPixel($x,$y,[Drawing.Color]::FromArgb($alpha,$c.R,$c.G,$c.B))
      }
    }
    $folder=[IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($Output))
    [IO.Directory]::CreateDirectory($folder) | Out-Null
    $result.Save($Output,[Drawing.Imaging.ImageFormat]::Png)
  }finally{$result.Dispose()}
}finally{$image.Dispose()}
