$Host.UI.RawUI.WindowTitle='Claude Code - Calendario iPad - INTERACTIVO'
Set-Location -LiteralPath 'C:\Users\lopez\OneDrive\Desktop\Temporal\Calendario iPad\Claude Code'
Write-Host 'Sesion real reanudada. Joel decide las solicitudes de permiso. No es el visor.' -ForegroundColor Cyan
$instruction=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'Continuacion comun.txt') -Raw
& 'C:\Users\lopez\.local\bin\claude.exe' --resume 'ffe758df-c17b-4225-8a99-3b8d51ca8578' --permission-mode manual $instruction
Write-Host ('CLI finalizo con codigo '+$LASTEXITCODE)
