Add-Type -AssemblyName System.Drawing
$source = Join-Path $PSScriptRoot '..\src\assets\polaroid-notepad.jpg'
$target = Join-Path $PSScriptRoot '..\src\assets\polaroid-notepad-soft-lines.jpg'
$original = [Drawing.Bitmap]::new((Resolve-Path $source).Path)
$result = [Drawing.Bitmap]::new($original)

try {
  # The ruled lines repeat every 44 pixels, starting at y=58. Only lighten
  # pixels darker than the paper immediately above and below each line.
  for ($y = 58; $y -le 718; $y += 44) {
    for ($dy = -2; $dy -le 2; $dy++) {
      $row = $y + $dy
      for ($x = 92; $x -lt 665; $x++) {
        $ink = $original.GetPixel($x, $row)
        $above = $original.GetPixel($x, $row - 6)
        $below = $original.GetPixel($x, $row + 6)
        $nearR = ($above.R + $below.R) / 2
        $nearG = ($above.G + $below.G) / 2
        $nearB = ($above.B + $below.B) / 2
        $difference = (($nearR - $ink.R) + ($nearG - $ink.G) + ($nearB - $ink.B)) / 3
        if ($difference -le 8) { continue }
        $blend = 0.8
        $color = [Drawing.Color]::FromArgb(
          [int][Math]::Round($ink.R + $blend * [Math]::Max(0, $nearR - $ink.R)),
          [int][Math]::Round($ink.G + $blend * [Math]::Max(0, $nearG - $ink.G)),
          [int][Math]::Round($ink.B + $blend * [Math]::Max(0, $nearB - $ink.B))
        )
        $result.SetPixel($x, $row, $color)
      }
    }
  }
  $result.Save($target, [Drawing.Imaging.ImageFormat]::Jpeg)
} finally {
  $result.Dispose()
  $original.Dispose()
}
