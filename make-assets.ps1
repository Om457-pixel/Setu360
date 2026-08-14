# Derives web and print assets from logo.png.
#
# The source is 1774x887 with a flat background, no alpha, and heavy padding:
# content occupies x 326..1464, y 320..550. We trim to content, key the flat
# background to transparency (distance-based so anti-aliased edges survive),
# and export the sizes each surface actually needs.

Add-Type -AssemblyName System.Drawing

$src = [System.Drawing.Bitmap]::new("$PSScriptRoot\logo.png")
$bg = $src.GetPixel(0, 0)
Write-Host ("background #{0:X2}{1:X2}{2:X2}" -f $bg.R, $bg.G, $bg.B)

# ---------- crop regions measured from the ink profile ----------
$lockup = [System.Drawing.Rectangle]::new(326, 320, 1464 - 326, 550 - 320)   # mark + wordmark
$mark = [System.Drawing.Rectangle]::new(326, 320, 554 - 326, 550 - 320)      # square mark only

# Keys the flat background to alpha 0, keeping colour on content pixels.
function Convert-ToTransparent {
  param([System.Drawing.Bitmap]$bitmap, [System.Drawing.Color]$background)
  $out = [System.Drawing.Bitmap]::new($bitmap.Width, $bitmap.Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  for ($y = 0; $y -lt $bitmap.Height; $y++) {
    for ($x = 0; $x -lt $bitmap.Width; $x++) {
      $c = $bitmap.GetPixel($x, $y)
      $d = [math]::Max([math]::Max([math]::Abs($c.R - $background.R), [math]::Abs($c.G - $background.G)), [math]::Abs($c.B - $background.B))
      if ($d -le 8) {
        $a = 0
      } elseif ($d -ge 40) {
        $a = 255
      } else {
        $a = [int](255 * ($d - 8) / 32)
      }
      $out.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($a, $c.R, $c.G, $c.B))
    }
  }
  return $out
}

function Save-Scaled {
  param([System.Drawing.Bitmap]$bitmap, [int]$width, [int]$height, [string]$path, [bool]$square = $false)
  $canvasW = if ($square) { [math]::Max($width, $height) } else { $width }
  $canvasH = if ($square) { [math]::Max($width, $height) } else { $height }
  $dst = [System.Drawing.Bitmap]::new($canvasW, $canvasH, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($dst)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)
  $offX = [int](($canvasW - $width) / 2)
  $offY = [int](($canvasH - $height) / 2)
  $g.DrawImage($bitmap, $offX, $offY, $width, $height)
  $g.Dispose()
  $dir = Split-Path $path -Parent
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  $dst.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $dst.Dispose()
  $kb = [math]::Round((Get-Item $path).Length / 1KB, 1)
  Write-Host ("  wrote {0}  ({1}x{2}, {3} KB)" -f (Split-Path $path -Leaf), $canvasW, $canvasH, $kb)
}

Write-Host "keying lockup..."
$lockCrop = $src.Clone($lockup, $src.PixelFormat)
$lockAlpha = Convert-ToTransparent -bitmap $lockCrop -background $bg

Write-Host "keying mark..."
$markCrop = $src.Clone($mark, $src.PixelFormat)
$markAlpha = Convert-ToTransparent -bitmap $markCrop -background $bg

$ratio = $lockAlpha.Height / $lockAlpha.Width

Write-Host "writing assets..."
# Frontend: nav lockup at 2x of a ~34px display height, plus mark for icons.
Save-Scaled $lockAlpha ([int](150 / $ratio)) 150 "$PSScriptRoot\frontend\public\logo.png"
Save-Scaled $markAlpha 256 256 "$PSScriptRoot\frontend\public\logo-mark.png" $true
Save-Scaled $markAlpha 512 512 "$PSScriptRoot\frontend\app\icon.png" $true
Save-Scaled $markAlpha 180 180 "$PSScriptRoot\frontend\app\apple-icon.png" $true

# Docs: full-resolution trimmed lockup and mark for the title page.
Save-Scaled $lockAlpha $lockAlpha.Width $lockAlpha.Height "$PSScriptRoot\docs\logo.png"
Save-Scaled $markAlpha 512 512 "$PSScriptRoot\docs\logo-mark.png" $true

# Report brief: the Go template embeds this as a data URI, so keep it small.
Save-Scaled $lockAlpha ([int](96 / $ratio)) 96 "$PSScriptRoot\backend\internal\report\assets\logo.png"

$lockCrop.Dispose(); $lockAlpha.Dispose(); $markCrop.Dispose(); $markAlpha.Dispose(); $src.Dispose()
Write-Host "done"
