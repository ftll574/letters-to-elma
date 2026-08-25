# art-metrics.ps1 — measured art diagnosis for the six chapter shots.
# Metrics per image (grid-sampled every 6px):
#   skyLum   = mean luminance of top 30% rows (sky)
#   grndLum  = mean luminance of bottom 35% rows (ground/foreground)
#   crushPct = % of sampled pixels with lum < 12 (crushed blacks)
#   warmPct  = % of pixels with R>B+22 and R>90 (amber/lantern warmth)
#   div      = distinct colour buckets (32-step RGB) / max sampled — painterly diversity
#   sat      = mean saturation proxy: (max-min)/max over channels
param()
Add-Type -AssemblyName System.Drawing
$dir = "$PWD\.art-shots\tour4"
$rows = @()
foreach ($f in (Get-ChildItem $dir -Filter *.png | Sort-Object Name)) {
  $bmp = New-Object System.Drawing.Bitmap($f.FullName)
  $W = $bmp.Width; $H = $bmp.Height
  $n=0; $skySum=0.0; $skyN=0; $grndSum=0.0; $grndN=0; $crush=0; $warm=0
  $buckets = @{}
  $satSum=0.0
  for ($y=0; $y -lt $H; $y+=6) {
    for ($x=0; $x -lt $W; $x+=6) {
      $p = $bmp.GetPixel($x,$y)
      $lum = 0.299*$p.R + 0.587*$p.G + 0.114*$p.B
      $n++
      if ($y -lt $H*0.30) { $skySum += $lum; $skyN++ }
      if ($y -gt $H*0.65) { $grndSum += $lum; $grndN++ }
      if ($lum -lt 12) { $crush++ }
      if ($p.R -gt $p.B + 22 -and $p.R -gt 90) { $warm++ }
      $mx = [Math]::Max($p.R,[Math]::Max($p.G,$p.B)); $mn = [Math]::Min($p.R,[Math]::Min($p.G,$p.B))
      if ($mx -gt 0) { $satSum += ($mx-$mn)/$mx }
      $k = "{0}.{1}.{2}" -f ([int]($p.R/32)),([int]($p.G/32)),([int]($p.B/32))
      if ($buckets.ContainsKey($k)) { $buckets[$k]++ } else { $buckets[$k]=1 }
    }
  }
  $bmp.Dispose()
  $rows += [pscustomobject]@{
    file=$f.Name
    skyLum=[int]($skySum/$skyN)
    grndLum=[int]($grndSum/$grnN)
    crush=[math]::Round(100*$crush/$n,1)
    warm=[math]::Round(100*$warm/$n,2)
    div=$buckets.Count
    sat=[math]::Round(100*$satSum/$n,1)
  }
}
$rows | Format-Table -AutoSize | Out-String
