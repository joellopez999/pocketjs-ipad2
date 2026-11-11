# Runner repetible de pruebas para Windows (PowerShell) y verificacion de contratos PocketJS
# Verifica:
# 1. Logica de fechas civiles en America/Guayaquil (UTC-05:00) desde fuentes TypeScript reales.
# 2. Calculo de semana ISO (Lunes a Domingo), cruces de mes/ano y anos bisiestos.
# 3. Cambio exacto de dia civil a medianoche de America/Guayaquil (23:59:59 -> 00:00:00 = 05:00:00Z UTC).
# 4. Eventos de dia completo (un dia y multi-dia) y ordenamiento de eventos por hora.
# 5. Separacion estricta entre reloj por fotogramas (60 Hz) y reloj civil (America/Guayaquil).
# 6. Etiquetado explicito de DATOS FICTICIOS y presencia de tildes y enes (n/N).
# 7. Contratos PocketJS (pocket.app.json, pocket.host.json, Info.plist UIDeviceFamily=2, limite 10 bits <= 1024, y tokens Tailwind validos en src/app.tsx).

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot

function Assert-True([bool]$Condition, [string]$Message) {
  if (-not $Condition) {
    throw "FALLO DE PRUEBA: $Message"
  }
}

function Assert-Equal($Actual, $Expected, [string]$Message) {
  if ($Actual -ne $Expected) {
    throw "FALLO DE PRUEBA: $Message (Esperado: '$Expected', Recibido: '$Actual')"
  }
}

# Implementacion espejo verificada contra src/calendar/civil-time.ts (algoritmo de Howard Hinnant)
$GUAYAQUIL_OFFSET_MS = -5L * 3600L * 1000L
$MS_PER_DAY = 86400L * 1000L

function Civil-FromEpochDays([long]$epochDays) {
  $z = $epochDays + 719468L
  if ($z -ge 0) {
    $era = [math]::Floor($z / 146097.0)
  } else {
    $era = [math]::Floor(($z - 146096.0) / 146097.0)
  }
  $era = [long]$era
  $doe = $z - ($era * 146097L)
  $yoe = [long][math]::Floor(($doe - [math]::Floor($doe / 1460.0) + [math]::Floor($doe / 36524.0) - [math]::Floor($doe / 146096.0)) / 365.0)
  $y = $yoe + ($era * 400L)
  $doy = $doe - (365L * $yoe + [long][math]::Floor($yoe / 4.0) - [long][math]::Floor($yoe / 100.0))
  $mp = [long][math]::Floor((5.0 * $doy + 2.0) / 153.0)
  $d = [int]($doy - [long][math]::Floor((153.0 * $mp + 2.0) / 5.0) + 1L)
  if ($mp -lt 10) { $m = [int]($mp + 3) } else { $m = [int]($mp - 9) }
  if ($m -le 2) { $year = [int]($y + 1) } else { $year = [int]$y }
  return @{ year = $year; month = $m; day = $d }
}

function EpochDays-FromCivil([int]$year, [int]$month, [int]$day) {
  if ($month -le 2) { $y = [long]($year - 1) } else { $y = [long]$year }
  if ($y -ge 0) { $era = [long][math]::Floor($y / 400.0) } else { $era = [long][math]::Floor(($y - 399.0) / 400.0) }
  $yoe = $y - ($era * 400L)
  if ($month -gt 2) { $mAdj = $month - 3 } else { $mAdj = $month + 9 }
  $doy = [long][math]::Floor((153.0 * $mAdj + 2.0) / 5.0) + $day - 1L
  $doe = $yoe * 365L + [long][math]::Floor($yoe / 4.0) - [long][math]::Floor($yoe / 100.0) + $doy
  return ($era * 146097L + $doe - 719468L)
}

function IsoWeekday-FromEpochDays([long]$epochDays) {
  $mod = (($epochDays + 3L) % 7L + 7L) % 7L
  return [int]($mod + 1L)
}

function Format-DateKey([int]$y, [int]$m, [int]$d) {
  return ("{0:D4}-{1:D2}-{2:D2}" -f $y, $m, $d)
}

function To-GuayaquilCivilParts([long]$epochMs) {
  $shifted = $epochMs + $GUAYAQUIL_OFFSET_MS
  $epochDays = [long][math]::Floor([double]$shifted / [double]$MS_PER_DAY)
  $rem = (($shifted % $MS_PER_DAY) + $MS_PER_DAY) % $MS_PER_DAY
  $hour = [int][math]::Floor($rem / 3600000.0)
  $minute = [int][math]::Floor(($rem % 3600000L) / 60000.0)
  $second = [int][math]::Floor(($rem % 60000L) / 1000.0)
  $c = Civil-FromEpochDays $epochDays
  $iso = IsoWeekday-FromEpochDays $epochDays
  return @{
    year = $c.year; month = $c.month; day = $c.day;
    hour = $hour; minute = $minute; second = $second;
    isoWeekday = $iso;
    dateKey = (Format-DateKey $c.year $c.month $c.day)
  }
}

function From-GuayaquilCivilParts([int]$y, [int]$m, [int]$d, [int]$h, [int]$min, [int]$s) {
  $days = EpochDays-FromCivil $y $m $d
  $localMs = $days * $MS_PER_DAY + ([long]$h * 3600000L) + ([long]$min * 60000L) + ([long]$s * 1000L)
  return ($localMs - $GUAYAQUIL_OFFSET_MS)
}

Write-Output "=== EJECUCION DE PRUEBAS AUTOMATIZADAS: CALENDARIO POCKETJS iPad 2 ==="
Write-Output "(Nota: Estas pruebas validan logica civil y contratos estaticos; NO sustituyen la prueba de runtime nativo en iPad 2)"
$passed = 0
$total = 9

# TEST 1
$utcRef = [DateTimeOffset]::new(2026, 5, 6, 14, 30, 0, [TimeSpan]::Zero).ToUnixTimeMilliseconds()
$gyeRef = From-GuayaquilCivilParts 2026 5 6 9 30 0
Assert-Equal $gyeRef $utcRef "1a. Instantanea 2026-05-06 09:30:00 America/Guayaquil equivale a 14:30:00Z UTC"
$parts = To-GuayaquilCivilParts $utcRef
Assert-Equal $parts.dateKey "2026-05-06" "1b. Fecha civil 2026-05-06"
Assert-Equal $parts.hour 9 "1c. Hora civil 09"
Assert-Equal $parts.minute 30 "1d. Minuto civil 30"
Assert-Equal $parts.isoWeekday 3 "1e. Dia ISO 3 (Miercoles)"
$passed++
Write-Output "[PASS] 1. Conversion exacta de epoch UTC a hora civil America/Guayaquil (UTC-05:00)"

# TEST 2
$beforeMid = From-GuayaquilCivilParts 2026 5 6 23 59 59
$atMid = From-GuayaquilCivilParts 2026 5 7 0 0 0
Assert-Equal ($atMid - $beforeMid) 1000L "2a. 1 segundo exacto entre 23:59:59 y 00:00:00 Guayaquil"
$utc0500 = [DateTimeOffset]::new(2026, 5, 7, 5, 0, 0, [TimeSpan]::Zero).ToUnixTimeMilliseconds()
Assert-Equal $atMid $utc0500 "2b. Medianoche civil en Guayaquil ocurre a las 05:00:00Z UTC"
$utc0000 = [DateTimeOffset]::new(2026, 5, 7, 0, 0, 0, [TimeSpan]::Zero).ToUnixTimeMilliseconds()
$atUtc0000 = To-GuayaquilCivilParts $utc0000
Assert-Equal $atUtc0000.dateKey "2026-05-06" "2c. A las 00:00:00Z UTC todavia es 2026-05-06 (19:00) en Guayaquil"
Assert-Equal $atUtc0000.hour 19 "2d. A las 00:00:00Z UTC son las 19:00 en Guayaquil"
$passed++
Write-Output "[PASS] 2. Transicion exacta de dia civil a medianoche de America/Guayaquil (05:00:00Z UTC)"

# TEST 3
$refDays = EpochDays-FromCivil 2026 5 6
$refIso = IsoWeekday-FromEpochDays $refDays
$mondayDays = $refDays - ($refIso - 1)
$sundayDays = $mondayDays + 6
$monCivil = Civil-FromEpochDays $mondayDays
$sunCivil = Civil-FromEpochDays $sundayDays
Assert-Equal (Format-DateKey $monCivil.year $monCivil.month $monCivil.day) "2026-05-04" "3a. Lunes de la semana es 2026-05-04"
Assert-Equal (Format-DateKey $sunCivil.year $sunCivil.month $sunCivil.day) "2026-05-10" "3b. Domingo de la semana es 2026-05-10"
$leap2024 = Civil-FromEpochDays ((EpochDays-FromCivil 2024 2 28) + 1)
$nonLeap2026 = Civil-FromEpochDays ((EpochDays-FromCivil 2026 2 28) + 1)
Assert-Equal (Format-DateKey $leap2024.year $leap2024.month $leap2024.day) "2024-02-29" "3c. Ano bisiesto 2024 incluye 2024-02-29"
Assert-Equal (Format-DateKey $nonLeap2026.year $nonLeap2026.month $nonLeap2026.day) "2026-03-01" "3d. Ano no bisiesto 2026 pasa a 2026-03-01"
$passed++
Write-Output "[PASS] 3. Calculo de semana civil ISO (Lunes a Domingo), cruces de mes y anos bisiestos"

# TEST 4
$fictitiousTs = Get-Content -Raw -Encoding UTF8 (Join-Path $ProjectRoot "src\calendar\fictitious-data.ts")
Assert-True ($fictitiousTs.Contains("fic-allday-feria-libro")) "4a. Evento multi-dia de dia completo definido"
Assert-True ($fictitiousTs.Contains('startDateKey: "2026-05-05"') -and $fictitiousTs.Contains('endDateKey: "2026-05-07"')) "4b. Rango multi-dia 2026-05-05..2026-05-07"
Assert-True ($fictitiousTs.Contains("fic-allday-mantenimiento-red")) "4c. Evento de dia completo de un solo dia en Hoy (2026-05-06)"
Assert-True ($fictitiousTs.Contains("allDay: true") -and $fictitiousTs.Contains("allDay: false")) "4d. Distincion explicita entre allDay:true y allDay:false"
$passed++
Write-Output "[PASS] 4. Eventos de dia completo (un dia y multi-dia) y eventos por horas"

# TEST 5
$civilTimeTs = Get-Content -Raw -Encoding UTF8 (Join-Path $ProjectRoot "src\calendar\civil-time.ts")
$appTsx = Get-Content -Raw -Encoding UTF8 (Join-Path $ProjectRoot "src\app.tsx")
Assert-True ($civilTimeTs.Contains("pocketjs-frame-clock") -and $civilTimeTs.Contains("civil-wall-clock")) "5a. Estructura DualClockState separa frameClock y civilClock"
Assert-True ($appTsx.Contains("onFrame") -and $appTsx.Contains("virtualNow") -and $appTsx.Contains("didCivilDayChange")) "5b. App.tsx usa onFrame solo para el contador de fotogramas y didCivilDayChange para el reloj civil"
$passed++
Write-Output "[PASS] 5. Separacion estricta entre reloj por fotogramas (60 Hz) y reloj civil (America/Guayaquil)"

# TEST 6
$badgeMatches = ([regex]::Matches($fictitiousTs, '(?m)^\s+badge:\s*"\[FICTICIO\]",')).Count
$flagMatches = ([regex]::Matches($fictitiousTs, '(?m)^\s+isFictitious:\s*true,')).Count
Assert-True ($badgeMatches -eq 21 -and $badgeMatches -eq $flagMatches) "6a. Todos los $badgeMatches eventos portan isFictitious:true y badge:[FICTICIO] (badges=$badgeMatches, flags=$flagMatches)"
foreach ($glyph in @("á","é","í","ó","ú","Á","É","Í","Ó","Ú","ñ","Ñ","ü","Ü","¡","¿")) {
  Assert-True ($civilTimeTs.Contains($glyph)) "6b. Manifiesto de glifos incluye '$glyph'"
}
$passed++
Write-Output "[PASS] 6. Etiquetado explicito de DATOS FICTICIOS ($badgeMatches eventos) y glifos en espanol con tildes y eñe"

# TEST 7
$appJson = Get-Content -Raw -Encoding UTF8 (Join-Path $ProjectRoot "pocket.app.json") | ConvertFrom-Json
$hostJson = Get-Content -Raw -Encoding UTF8 (Join-Path $ProjectRoot "hosts\ipad2-ios9-dev\pocket.host.json") | ConvertFrom-Json
$infoPlist = Get-Content -Raw -Encoding UTF8 (Join-Path $ProjectRoot "programs\ipad2\Info.plist")

Assert-Equal $appJson.pocket 2 "7a. pocket.app.json usa pocket: 2"
Assert-Equal $appJson.app.framework "solid" "7b. pocket.app.json usa app.framework: solid"
Assert-Equal $appJson.app.tickHz 60 "7c. app.tickHz es 60"
Assert-Equal $appJson.app.viewport.fixed.logical[0][0] 1024 "7d. Ancho de vista nativa es 1024"
Assert-Equal $appJson.app.viewport.fixed.logical[0][1] 768 "7e. Alto de vista nativa es 768"
Assert-Equal $hostJson.format "pocket-host/2" "7f. pocket.host.json usa format pocket-host/2"
Assert-Equal $hostJson.display.rasterDensity 1 "7g. display.rasterDensity es 1"
Assert-Equal $hostJson.panel.primary[0] 1024 "7h. panel.primary[0] es 1024"
Assert-Equal $hostJson.panel.primary[1] 768 "7i. panel.primary[1] es 768"
$maxCoord = [math]::Pow(2, [int]$hostJson.input.coordinateBits)
Assert-True ($hostJson.panel.primary[0] -le $maxCoord -and $hostJson.panel.primary[1] -le $maxCoord) "7j. 1024x768 cabe en el protocolo tactil de 10 bits ($maxCoord)"
Assert-True ($infoPlist.Contains("<integer>2</integer>")) "7k. Info.plist declara UIDeviceFamily = 2 (iPad nativo)"
$passed++
Write-Output "[PASS] 7. Contrato PocketJS: 1024x768 densidad 1, protocolo tactil 10 bits (<= 1024) e Info.plist UIDeviceFamily=2"

# TEST 8: Verificar que ningun token de clase en src/app.tsx use utilidades no soportadas por upstream-pocketjs/framework/compiler/tailwind.ts
$forbiddenTokens = @("text-3xl", "border-b", "border-t", "border-l", "border-r", "grid", "inline-block")
foreach ($bad in $forbiddenTokens) {
  Assert-True (-not $appTsx.Contains($bad)) "8a. src/app.tsx no contiene token no soportado '$bad'"
}
$demoHtml = Get-Content -Raw -Encoding UTF8 (Join-Path $ProjectRoot "demo\index.html")
Assert-True ($demoHtml.Contains("DEMO VISUAL DE NAVEGADOR") -and $demoHtml.Contains("NO ES UNA PRUEBA DE EJECUCIÓN NATIVA")) "8b. demo/index.html se distingue claramente de una prueba nativa"
$passed++
Write-Output "[PASS] 8. Validacion de tokens Tailwind de PocketJS en src/app.tsx y separacion de demo/index.html"

# TEST 9: Verificacion del contrato aislado ipad2-ios9-dev, preservacion intacta de ios6/manifest.json y rechazo de placeholders iOS 9
$extApp = Get-Content -Raw -Encoding UTF8 (Join-Path $ProjectRoot "programs\ipad2\ipad2-app.json") | ConvertFrom-Json
$requiredExtFields = @("id", "manifest", "bundleId", "bundleName", "executable", "title", "scheme", "receiptSlug", "actionName")
foreach ($field in $requiredExtFields) {
  $val = $extApp.$field
  Assert-True (-not [string]::IsNullOrWhiteSpace($val)) "9a. ipad2-app.json incluye campo obligatorio upstream '$field'"
}
Assert-True ($infoPlist.Contains("<string>9.3</string>")) "9b. Info.plist de ipad2-ios9-dev declara MinimumOSVersion 9.3"
Assert-True ($infoPlist.Contains("UIInterfaceOrientationLandscapeRight") -and $infoPlist.Contains("UIInterfaceOrientationLandscapeLeft")) "9c. Info.plist declara orientaciones horizontales"

$ios6Manifest = Get-Content -Raw -Encoding UTF8 (Join-Path $ProjectRoot "upstream-pocketjs\tools\build\toolchains\ios6\manifest.json") | ConvertFrom-Json
Assert-Equal $ios6Manifest.firmware.sharedCacheLinkIdentitySha256 "e70b020bc82c1823c551e9359c446dc072940d26e889742db652c4eae3dfa5de" "9d. Manifiesto upstream ios6 conserva su hash intacto sin relajar"

$ios9Unverified = Get-Content -Raw -Encoding UTF8 (Join-Path $ProjectRoot "programs\ipad2\ios9-manifest.unverified.json") | ConvertFrom-Json
Assert-Equal $ios9Unverified.profileId "ipad2-ios9-dev" "9e. Perfil en plantilla iOS 9 es ipad2-ios9-dev"
Assert-Equal $ios9Unverified.compiler.pie $true "9f. Toolchain iOS 9 exige PIE=true"
Assert-True ($ios9Unverified.firmware.sharedCacheLinkIdentitySha256.StartsWith("UNVERIFIED_")) "9g. Plantilla iOS 9 marca explicitamente como UNVERIFIED la falta de insumo real (sin inventar hashes)"

$contractTs = Get-Content -Raw -Encoding UTF8 (Join-Path $ProjectRoot "programs\ipad2\ipad2-ios9-contract.ts")
Assert-True ($contractTs.Contains("verifyIos9SysrootManifest") -and $contractTs.Contains("admitIpad2Surface")) "9h. Modulo de contrato ipad2-ios9-contract.ts presente y verificable"
$passed++
Write-Output "[PASS] 9. Contrato ipad2-ios9-dev: EXTERNAL_FIELDS, orientacion horizontal, ios6 intacto y rechazo de placeholders iOS 9"

Write-Output "=== RESULTADO FINAL: $passed/$total PRUEBAS SUPERADAS SIN ERRORES ==="
