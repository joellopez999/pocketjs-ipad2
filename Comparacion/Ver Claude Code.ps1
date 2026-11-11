$Host.UI.RawUI.WindowTitle='Claude Code - Resultado y bloqueos - SOLO LECTURA'
Write-Host 'CLAUDE CODE: TERMINADO CON ENTREGA PARCIAL; NO SIGUE EJECUTANDOSE' -ForegroundColor Yellow
Write-Host 'Visor de solo lectura. No es una nueva sesion del agente.'
Get-Content -LiteralPath (Join-Path $PSScriptRoot 'Estado actual.txt')
Write-Host "`n=== RESULTADO DEL AGENTE ===" -ForegroundColor Cyan
Get-Content -LiteralPath (Join-Path (Split-Path $PSScriptRoot -Parent) 'Claude Code\Resultado.md')
