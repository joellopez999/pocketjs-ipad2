$Host.UI.RawUI.WindowTitle='Antigravity - Calendario iPad - INTERACTIVO'
Set-Location -LiteralPath 'C:\Users\lopez\OneDrive\Desktop\Temporal\Calendario iPad\Antigravity'
Write-Host 'Sesion real reanudada. Joel decide los permisos de comandos. No es el visor.' -ForegroundColor Cyan
$instruction=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'Continuacion comun.txt') -Raw
& 'C:\Users\lopez\AppData\Local\agy\bin\agy.exe' --conversation '3d401de7-af3f-4ce9-a664-ecbcf70b43ea' --mode accept-edits -i $instruction
Write-Host ('CLI finalizo con codigo '+$LASTEXITCODE)
