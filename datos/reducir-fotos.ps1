# Reduce las fotos de fotos\ a 800 px de lado mayor y JPEG calidad 82 (para que la web cargue rapido en el movil).
# Uso: powershell -ExecutionPolicy Bypass -File datos\reducir-fotos.ps1
Add-Type -AssemblyName System.Drawing
$carpeta = Join-Path (Split-Path $PSScriptRoot) 'fotos'
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$param = New-Object System.Drawing.Imaging.EncoderParameters 1
$param.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 82L
foreach ($f in Get-ChildItem $carpeta -Filter *.jpg) {
  $img = [System.Drawing.Image]::FromFile($f.FullName)
  $k = [Math]::Min(1.0, 800.0 / [Math]::Max($img.Width, $img.Height))
  $w = [int]($img.Width * $k); $h = [int]($img.Height * $k)
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.DrawImage($img, 0, 0, $w, $h)
  $g.Dispose(); $img.Dispose()
  $tmp = "$($f.FullName).tmp"
  $bmp.Save($tmp, $codec, $param); $bmp.Dispose()
  Move-Item -Force $tmp $f.FullName
}
"{0:N1} MB" -f ((Get-ChildItem $carpeta -Filter *.jpg | Measure-Object Length -Sum).Sum / 1MB)
