Add-Type -AssemblyName System.Drawing
$dir = Join-Path $PSScriptRoot "..\public\assets\renaissance\objects"
$maxW = 800
Get-ChildItem -Path $dir -Filter *.png | ForEach-Object {
  $img = [System.Drawing.Image]::FromFile($_.FullName)
  $w = $img.Width
  $h = $img.Height
  if ($w -le $maxW) {
    $img.Dispose()
    Write-Output ($_.Name + ": " + $w + "px ok")
    return
  }
  $nw = $maxW
  $nh = [int][math]::Round($h * ($maxW / $w))
  $bmp = New-Object System.Drawing.Bitmap $nw, $nh
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.DrawImage($img, 0, 0, $nw, $nh)
  $g.Dispose()
  $img.Dispose()
  $tmp = $_.FullName + ".tmp.png"
  $bmp.Save($tmp, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Move-Item -Force $tmp $_.FullName
  $kb = [math]::Round((Get-Item $_.FullName).Length / 1KB)
  Write-Output ($_.Name + ": " + $w + " -> " + $nw + "px, " + $kb + " KB")
}
