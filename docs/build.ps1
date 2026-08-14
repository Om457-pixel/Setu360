# Rebuilds the submission PDF. Runs pdflatex three times so the table of
# contents, table list and cross-references all resolve.
#   powershell -ExecutionPolicy Bypass -File .\build.ps1

$doc = "Setu360-Prototype-Documentation"
Push-Location $PSScriptRoot

for ($i = 1; $i -le 3; $i++) {
  Write-Host "pass $i of 3..." -ForegroundColor Cyan
  & pdflatex -enable-installer -interaction=nonstopmode "$doc.tex" | Out-Null
}

$errors = Select-String -Path "$doc.log" -Pattern "^!" -ErrorAction SilentlyContinue
if ($errors) {
  Write-Host "LaTeX reported errors:" -ForegroundColor Red
  $errors | ForEach-Object { Write-Host "  $($_.Line)" }
} else {
  $pdf = Get-Item "$doc.pdf"
  Write-Host "OK  $($pdf.Name)  $([math]::Round($pdf.Length / 1KB, 1)) KB" -ForegroundColor Green
}

# Keep the directory to just the source and the deliverable.
Remove-Item -Force -ErrorAction SilentlyContinue "$doc.aux", "$doc.log", "$doc.out", "$doc.toc", "$doc.lot", "$doc.lof"
Pop-Location
