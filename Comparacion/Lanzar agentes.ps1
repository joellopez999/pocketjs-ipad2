$ErrorActionPreference='Stop'
$root=$PSScriptRoot | Split-Path -Parent
$prompt=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'Encargo comun.txt') -Raw
$quoted='"'+($prompt.Replace('"','\"'))+'"'
$jobs=@()
$specs=@(
 @{Name='Claude Code';Exe='C:\Users\lopez\.local\bin\claude.exe';Args=('-p '+$quoted+' --permission-mode acceptEdits --output-format json')},
 @{Name='Antigravity';Exe='C:\Users\lopez\AppData\Local\agy\bin\agy.exe';Args=('-p '+$quoted+' --mode accept-edits --output-format json --log-file "'+(Join-Path $root 'Antigravity\Registro CLI.log')+'"')}
)
foreach($s in $specs){
 $dir=Join-Path $root $s.Name
 try{
  $p=Start-Process -FilePath $s.Exe -ArgumentList $s.Args -WorkingDirectory $dir -RedirectStandardOutput (Join-Path $dir 'Salida.json') -RedirectStandardError (Join-Path $dir 'Errores.log') -PassThru -NoNewWindow
  $row=[ordered]@{Agent=$s.Name;PID=$p.Id;Directory=$dir;Status='Iniciado';Command=($s.Exe+' -p [Encargo comun.txt] '+ $(if($s.Name -eq 'Claude Code'){'--permission-mode acceptEdits --output-format json'}else{'--mode accept-edits --output-format json --log-file Registro CLI.log'}))}
  $row | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $dir 'Estado.json') -Encoding UTF8
  $jobs+=@{Process=$p;Row=$row;Directory=$dir}
  Write-Output ('INICIADO '+$s.Name+' PID '+$p.Id)
 }catch{
  @{Agent=$s.Name;Status='Error de inicio';Error=$_.Exception.Message} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $dir 'Estado.json') -Encoding UTF8
  Write-Output ('ERROR '+$s.Name+' '+$_.Exception.Message)
 }
}
foreach($j in $jobs){
 $j.Process.WaitForExit()
 $j.Process.Refresh()
 $j.Row.Status='Terminado';$j.Row.ExitCode=$j.Process.ExitCode
 $j.Row | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $j.Directory 'Estado.json') -Encoding UTF8
 Write-Output ('TERMINADO '+$j.Row.Agent+' PID '+$j.Process.Id+' ExitCode '+$j.Process.ExitCode)
}
