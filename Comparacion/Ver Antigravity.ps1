$Host.UI.RawUI.WindowTitle='Antigravity - Bloqueo confirmado - SOLO LECTURA'
Write-Host 'ANTIGRAVITY: TERMINADO SIN SOLUCION; BLOQUEADO POR PERMISOS' -ForegroundColor Yellow
Write-Host 'Visor de solo lectura. No es una nueva sesion del agente.'
Get-Content -LiteralPath (Join-Path $PSScriptRoot 'Estado actual.txt')
Write-Host "`n=== EVIDENCIA ESTRUCTURADA ===" -ForegroundColor Cyan
$j=Get-Content -LiteralPath (Join-Path (Split-Path $PSScriptRoot -Parent) 'Antigravity\Salida.json') -Raw | ConvertFrom-Json
Write-Host ('Turnos: '+$j.num_turns+'; duracion declarada: '+$j.duration_seconds+' segundos')
$j.denied_actions | Format-Table action,display_name
Write-Host 'Registro CLI.log confirma: Print mode: soft-denying tool confirmation RunCommand. No se esperan permisos ahora: el proceso ya termino.'
