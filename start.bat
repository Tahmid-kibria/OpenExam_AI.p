@echo off
setlocal EnableDelayedExpansion
title OpenExam AI - Server Controller
cd /d "%~dp0"

:: Switch console to UTF-8 for crisp block graphics, sparkles, and box borders
chcp 65001 >nul 2>&1
color 0F

:: Enable Windows 10/11 Virtual Terminal Processing (24-bit TrueColor + cursor control) & unblock local files
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "try { $sig = '[DllImport(\"kernel32.dll\")] public static extern IntPtr GetStdHandle(int h); [DllImport(\"kernel32.dll\")] public static extern bool GetConsoleMode(IntPtr h, out uint m); [DllImport(\"kernel32.dll\")] public static extern bool SetConsoleMode(IntPtr h, uint m);'; $k = Add-Type -MemberDefinition $sig -Name 'Win32VT' -Namespace 'OE' -PassThru; $h = $k::GetStdHandle(-11); $m = 0; if ($k::GetConsoleMode($h, [ref]$m)) { [void]$k::SetConsoleMode($h, $m -bor 4) } } catch {}; Get-ChildItem -LiteralPath '%~dp0' -File -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue" >nul 2>&1

:: Capture real ESC byte for TrueColor & VT100 terminal graphics
for /f %%A in ('echo prompt $E^| cmd') do set "ESC=%%A"
set "RST=%ESC%[0m"
set "BOLD=%ESC%[1m"
set "CYN=%ESC%[38;2;56;189;248m"
set "SKY=%ESC%[38;2;2;132;199m"
set "BLU=%ESC%[38;2;99;102;241m"
set "VIO=%ESC%[38;2;192;132;252m"
set "CRL=%ESC%[38;2;251;113;133m"
set "GRN=%ESC%[38;2;52;211;153m"
set "YLW=%ESC%[38;2;251;191;36m"
set "RED=%ESC%[38;2;248;113;113m"
set "WHT=%ESC%[38;2;248;250;252m"
set "MUT=%ESC%[38;2;148;163;184m"
set "GRY=%ESC%[38;2;100;116;139m"

set "APP_PORT=3000"
if not "%PORT%"=="" set "APP_PORT=%PORT%"
set "ANIM_SHOWN=0"

if /I "%~1"=="on" goto :start_dev
if /I "%~1"=="start" goto :start_dev
if /I "%~1"=="off" goto :stop_server
if /I "%~1"=="stop" goto :stop_server
if /I "%~1"=="restart" goto :restart_dev
if /I "%~1"=="build" goto :start_prod
if /I "%~1"=="prod" goto :start_prod
if /I "%~1"=="unblock" goto :unblock_all

:menu
if "%ANIM_SHOWN%"=="0" (
  call :run_fx boot
  set "ANIM_SHOWN=1"
)
call :probe_status
call :run_fx menu
set "RC=%errorlevel%"
if "%RC%"=="11" goto :start_dev
if "%RC%"=="12" goto :stop_server
if "%RC%"=="13" goto :restart_dev
if "%RC%"=="14" goto :start_prod
if "%RC%"=="15" goto :install_deps
if "%RC%"=="16" goto :unblock_all
if "%RC%"=="17" (
  set "ANIM_SHOWN=0"
  goto :menu
)
if "%RC%"=="10" exit /b 0

:: Classic text fallback if interactive console key polling is unavailable
cls
call :print_banner
echo   %CYN%╭────────────────────────────────────────────────────────────────────────╮%RST%
echo   %CYN%│%RST%  %BOLD%%WHT%OPENEXAM AI%RST% %MUT%· Control Deck%RST%                 !SRV_BADGE!    %YLW%Port:%RST% %CYN%%APP_PORT%%RST%    %CYN%│%RST%
echo   %CYN%├────────────────────────────────────────────────────────────────────────┤%RST%
echo   %BLU%│%RST%  !ENV_BADGE!   !DEP_BADGE!   %GRY%URL:%RST% %CYN%http://localhost:%APP_PORT%%RST%              %BLU%│%RST%
echo   %BLU%├────────────────────────────────────────────────────────────────────────┤%RST%
echo   %VIO%│%RST%   %GRN%[1]%RST% Start Dev Server    %RED%[2]%RST% Stop Server     %YLW%[3]%RST% Clean Restart        %VIO%│%RST%
echo   %CYN%│%RST%   %VIO%[4]%RST% Production Build    %CYN%[5]%RST% Sync Deps       %SKY%[6]%RST% Unblock Files        %CYN%│%RST%
echo   %SKY%│%RST%   %CRL%[7]%RST% Replay Intro FX     %GRY%[0]%RST% Exit Console                                 %SKY%│%RST%
echo   %CYN%╰────────────────────────────────────────────────────────────────────────╯%RST%
echo.
set "CHOICE="
set /p "CHOICE=%BOLD%%CYN%  ▸ Select option [0-7]: %RST%"
if "%CHOICE%"=="1" goto :start_dev
if "%CHOICE%"=="2" goto :stop_server
if "%CHOICE%"=="3" goto :restart_dev
if "%CHOICE%"=="4" goto :start_prod
if "%CHOICE%"=="5" goto :install_deps
if "%CHOICE%"=="6" goto :unblock_all
if "%CHOICE%"=="7" (
  set "ANIM_SHOWN=0"
  goto :menu
)
if "%CHOICE%"=="0" exit /b 0
goto :menu

:run_fx
set "OE_FX_MODE=%~1"
set "OE_FX_PORT=%APP_PORT%"
set "OE_FX_LIVE=%PORT_LIVE%"
set "OE_FX_ENV=%ENV_READY%"
set "OE_FX_DEP=%DEP_READY%"
set "OE_FX_MSG=%~2"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$c = Get-Content -LiteralPath '%~f0' -Raw -Encoding UTF8; $m = [regex]::Match($c, '(?s)#PS_FX_BEGIN\r?\n(.*?)\r?\n#PS_FX_END'); if ($m.Success) { Invoke-Expression $m.Groups[1].Value } else { exit 99 }"
exit /b %errorlevel%

:print_banner
echo.
echo   %CYN%                         ✦      ✦      ✦                         %RST%
echo   %CYN%                      ▄████▄  ╱ %VIO%◈%CYN% ╲  ▄████▄                      %RST%
echo   %SKY%                      ██ ▀██▄ ╲   ╱ ▄██▀ ██                      %RST%
echo   %BLU%                      ▀██████▄▄███▄▄██████▀                      %RST%
echo   %VIO%                         ▀▀███████████▀▀                         %RST%
echo.
echo   %CYN%  █████  █████  ██████ ██   ██%RST% %BLU%██████ ██   ██  █████  ██   ██%RST%   %CRL%█████  ██%RST%
echo   %CYN% ██   ██ ██  ██ ██     ███  ██%RST% %BLU%██      ██ ██  ██   ██ ███ ███%RST%  %CRL%██   ██ ██%RST%
echo   %SKY% ██   ██ █████  █████  ██ █ ██%RST% %VIO%█████    ███   ███████ ██ █ ██%RST%  %VIO%███████ ██%RST%
echo   %BLU% ██   ██ ██     ██     ██  ███%RST% %VIO%██      ██ ██  ██   ██ ██   ██%RST%  %CYN%██   ██ ██%RST%
echo   %VIO%  █████  ██     ██████ ██   ██%RST% %CYN%██████ ██   ██ ██   ██ ██   ██%RST%  %CYN%██   ██ ██%RST%
echo.
echo   %MUT%            Academic OS · Student ^& Teacher Platform · RSIC Edition%RST%
echo.
goto :eof

:probe_status
set "PORT_LIVE=0"
for /f "tokens=5" %%P in ('netstat -ano 2^>nul ^| findstr /R /C:":%APP_PORT% .*LISTENING"') do (
  if not "%%P"=="0" set "PORT_LIVE=1"
)
if "!PORT_LIVE!"=="1" (
  set "SRV_BADGE=%GRN%● ONLINE %RST%"
) else (
  set "SRV_BADGE=%CYN%○ STANDBY%RST%"
)
if exist ".env" (
  set "ENV_READY=1"
  set "ENV_BADGE=%GRN%◆ .env Ready%RST%"
) else (
  set "ENV_READY=0"
  set "ENV_BADGE=%YLW%◇ .env Auto %RST%"
)
if exist "node_modules" (
  set "DEP_READY=1"
  set "DEP_BADGE=%GRN%◆ Deps Ready%RST%"
) else (
  set "DEP_READY=0"
  set "DEP_BADGE=%YLW%◇ Needs Init%RST%"
)
goto :eof

:anim_step
call :run_fx step "%~1"
goto :eof

:ensure_env
where node >nul 2>&1
if errorlevel 1 (
  echo %RED%  [ERROR]%RST% Node.js is not installed or not in PATH.
  echo           Install Node.js 20+ from https://nodejs.org/ and try again.
  if "%~1"=="" pause
  exit /b 1
)
if not exist ".env" (
  if exist ".env.example" (
    copy ".env.example" ".env" >nul
    call :anim_step "Created .env from .env.example"
  )
)
if not exist "node_modules" (
  call :anim_step "Preparing npm dependencies..."
  call npm install
  if errorlevel 1 (
    echo %RED%  [ERROR]%RST% npm install failed.
    if "%~1"=="" pause
    exit /b 1
  )
)
goto :eof

:kill_port
set "FOUND_PID="
for /f "tokens=5" %%P in ('netstat -ano 2^>nul ^| findstr /R /C:":%APP_PORT% .*LISTENING"') do (
  set "FOUND_PID=%%P"
  if not "!FOUND_PID!"=="0" (
    call :anim_step "Stopping process PID !FOUND_PID! on port %APP_PORT%"
    taskkill /F /T /PID !FOUND_PID! >nul 2>&1
  )
)
goto :eof

:start_dev
cls
call :print_banner
call :anim_step "Checking runtime & workspace"
call :ensure_env
if errorlevel 1 exit /b 1
call :kill_port
call :anim_step "Igniting OpenExam AI Dev Server on port %APP_PORT%"
echo.
echo   %CYN%╭────────────────────────────────────────────────────────────────────────╮%RST%
echo   %CYN%│%RST%  %GRN%● LIVE%RST%  %BOLD%%WHT%OpenExam AI%RST% running at %CYN%http://localhost:%APP_PORT%%RST%                  %CYN%│%RST%
echo   %CYN%│%RST%  %MUT%Press Ctrl+C to stop, or run "start.bat off" anytime.%RST%                 %CYN%│%RST%
echo   %CYN%╰────────────────────────────────────────────────────────────────────────╯%RST%
echo.
call npm run dev
if "%~1"=="" pause
exit /b %errorlevel%

:stop_server
cls
call :print_banner
call :kill_port
call :anim_step "Port %APP_PORT% cleared - OpenExam AI server stopped"
echo.
if "%~1"=="" (
  pause
  goto :menu
)
exit /b 0

:restart_dev
cls
call :print_banner
call :kill_port
call :anim_step "Cooling down port %APP_PORT% before relaunch"
timeout /t 1 /nobreak >nul
goto :start_dev

:start_prod
cls
call :print_banner
call :anim_step "Verifying runtime environment"
call :ensure_env
if errorlevel 1 exit /b 1
call :anim_step "Running TypeScript type-check"
call npm run lint
if errorlevel 1 (
  echo %RED%  [ERROR]%RST% Type-check failed. Fix errors before production start.
  if "%~1"=="" pause
  exit /b 1
)
call :anim_step "Compiling Vite + PWA production bundle"
call npm run build
if errorlevel 1 (
  echo %RED%  [ERROR]%RST% Build failed.
  if "%~1"=="" pause
  exit /b 1
)
call :kill_port
set "NODE_ENV=production"
call :anim_step "Launching production server at http://localhost:%APP_PORT%"
echo.
call npm start
if "%~1"=="" pause
exit /b %errorlevel%

:install_deps
cls
call :print_banner
call :anim_step "Syncing & updating npm dependencies"
call npm install
call :anim_step "All dependencies are up to date"
echo.
pause
goto :menu

:unblock_all
cls
call :print_banner
call :anim_step "Removing Windows Zone.Identifier flags from workspace"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-ChildItem -LiteralPath '%~dp0' -Recurse -File -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue"
call :anim_step "All project files unblocked - zero security prompts"
echo.
if "%~1"=="" (
  pause
  goto :menu
)
exit /b 0

:: ============================================================================
:: Embedded PowerShell TrueColor Animation & Live Console Engine
:: ============================================================================
#PS_FX_BEGIN
$OutputEncoding = [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$e = [char]27
$mode = $env:OE_FX_MODE
$port = if ($env:OE_FX_PORT) { $env:OE_FX_PORT } else { '3000' }

function RGB([int]$r, [int]$g, [int]$b) { return "$e[38;2;$r;$g;${b}m" }

function LerpColor([double]$t) {
  $stops = @(
    @(56, 189, 248),
    @(2, 132, 199),
    @(99, 102, 241),
    @(192, 132, 252),
    @(251, 113, 133),
    @(52, 211, 153),
    @(56, 189, 248)
  )
  $w = ($t - [math]::Floor($t)) * ($stops.Count - 1)
  $i = [math]::Floor($w)
  $f = $w - $i
  $c1 = $stops[$i]
  $c2 = $stops[[math]::Min($i + 1, $stops.Count - 1)]
  $r = [int]($c1[0] + ($c2[0] - $c1[0]) * $f)
  $g = [int]($c1[1] + ($c2[1] - $c1[1]) * $f)
  $b = [int]($c1[2] + ($c2[2] - $c1[2]) * $f)
  return RGB $r $g $b
}

function WaveText([string]$text, [double]$phase, [double]$spread = 0.014) {
  $sb = [System.Text.StringBuilder]::new()
  $chunkSize = 2
  for ($i = 0; $i -lt $text.Length; $i += $chunkSize) {
    $len = [math]::Min($chunkSize, $text.Length - $i)
    $part = $text.Substring($i, $len)
    if ($part.Trim().Length -eq 0) {
      [void]$sb.Append($part)
    } else {
      $col = LerpColor($phase + ($i * $spread))
      [void]$sb.Append($col)
      [void]$sb.Append($part)
    }
  }
  [void]$sb.Append("$e[0m")
  return $sb.ToString()
}

$wordLines = @(
  '  █████  █████  ██████ ██   ██ ██████ ██   ██  █████  ██   ██   █████  ██ '
  ' ██   ██ ██  ██ ██     ███  ██ ██      ██ ██  ██   ██ ███ ███  ██   ██ ██ '
  ' ██   ██ █████  █████  ██ █ ██ █████    ███   ███████ ██ █ ██  ███████ ██ '
  ' ██   ██ ██     ██     ██  ███ ██      ██ ██  ██   ██ ██   ██  ██   ██ ██ '
  '  █████  ██     ██████ ██   ██ ██████ ██   ██ ██   ██ ██   ██  ██   ██ ██ '
)

$stars = @(
  '       ·      ✧              ✦      ✦      ✦              ✧      ·        '
  '   ✧      ·               ▄████▄  ╱ ◈ ╲  ▄████▄               ·      ✦    '
  '           ✦              ██ ▀██▄ ╲   ╱ ▄██▀ ██              ✧            '
  '     ·          ✧         ▀██████▄▄███▄▄██████▀         ·          ✦      '
  '                          ▀▀███████████▀▀                                 '
)
$starsAlt = @(
  '       ✧      ·              ✧      ✦      ✧              ✦      ·        '
  '   ·      ✦               ▄████▄  ╱ ◇ ╲  ▄████▄               ✧      ·    '
  '           ✧              ██ ▀██▄ ╲   ╱ ▄██▀ ██              ✦            '
  '     ✦          ·         ▀██████▄▄███▄▄██████▀         ✧          ·      '
  '                          ▀▀███████████▀▀                                 '
)

if ($mode -eq 'step') {
  $msg = $env:OE_FX_MSG
  $frames = @('⠋','⠙','⠹','⠸','⠼','⠴','⠦','⠧','⠇','⠏')
  try {
    [Console]::Write("$e[?25l")
    for ($i = 0; $i -lt 10; $i++) {
      $s = $frames[$i % $frames.Length]
      $c = LerpColor($i * 0.1)
      $pulse = ('━' * (($i % 4) + 1)).PadRight(4, ' ')
      [Console]::Write("`r  $c$s$e[0m $e[1m$e[38;2;248;250;252m$msg$e[0m $c$pulse$e[0m   ")
      Start-Sleep -Milliseconds 42
    }
    [Console]::Write("`r  $e[38;2;52;211;153m✓$e[0m $e[38;2;248;250;252m$msg$e[0m           `n")
  } finally {
    [Console]::Write("$e[?25h$e[0m")
  }
  exit 0
}

if ($mode -eq 'boot') {
  $sub = 'Academic OS · Student & Teacher Platform · RSIC Edition'
  $spin = @('⠋','⠙','⠹','⠸','⠼','⠴','⠦','⠧','⠇','⠏')
  try {
    [Console]::Write("$e[?25l$e[2J")
    $total = 24
    for ($f = 0; $f -le $total; $f++) {
      try {
        if ([Console]::KeyAvailable) {
          [void][Console]::ReadKey($true)
          break
        }
      } catch {}
      $p = $f * 0.045
      $sb = [System.Text.StringBuilder]::new("$e[H`n")
      $emblem = if (($f % 6) -lt 3) { $stars } else { $starsAlt }
      for ($r = 0; $r -lt $emblem.Length; $r++) {
        $showRows = [math]::Floor(($f / 8.0) * $emblem.Length) + 1
        if ($r -lt $showRows) {
          [void]$sb.AppendLine("  " + (WaveText $emblem[$r] ($p + $r * 0.06) 0.016) + "$e[K")
        } else {
          [void]$sb.AppendLine("$e[K")
        }
      }
      [void]$sb.AppendLine("$e[K")
      $revealCols = [math]::Min(74, [math]::Floor(($f / 14.0) * 74) + 4)
      for ($r = 0; $r -lt $wordLines.Length; $r++) {
        $slice = $wordLines[$r].Substring(0, $revealCols).PadRight(74)
        [void]$sb.AppendLine("  " + (WaveText $slice ($p + $r * 0.045) 0.012) + "$e[K")
      }
      [void]$sb.AppendLine("$e[K")
      $subChars = [math]::Min($sub.Length, [math]::Floor(($f / 18.0) * $sub.Length) + 6)
      $subVis = $sub.Substring(0, $subChars)
      [void]$sb.AppendLine("            " + (WaveText $subVis ($p * 0.8) 0.015) + "$e[K")
      [void]$sb.AppendLine("$e[K")
      $pct = [math]::Min(100, [math]::Round(($f / $total) * 100))
      $fill = [math]::Round(($pct / 100.0) * 38)
      $barFill = '█' * $fill
      $barRest = '░' * (38 - $fill)
      $sp = $spin[$f % $spin.Length]
      $spCol = LerpColor($p)
      [void]$sb.AppendLine("          $spCol$sp$e[0m  $e[38;2;56;189;248m[$e[0m" + (WaveText $barFill $p 0.025) + "$e[38;2;71;85;105m$barRest$e[38;2;56;189;248m]$e[0m  $e[1m$e[38;2;248;250;252m$pct%$e[0m  $e[38;2;100;116;139m(any key skips)$e[0m$e[K")
      [Console]::Write($sb.ToString())
      Start-Sleep -Milliseconds 48
    }
  } finally {
    [Console]::Write("$e[?25h$e[0m")
  }
  exit 0
}

if ($mode -eq 'menu') {
  try {
    [void][Console]::KeyAvailable
  } catch {
    exit 99
  }

  $isLive = ($env:OE_FX_LIVE -eq '1')
  $hasEnv = ($env:OE_FX_ENV -eq '1')
  $hasDep = ($env:OE_FX_DEP -eq '1')
  $envText = if ($hasEnv) { '◆ .env Ready' } else { '◇ .env Auto ' }
  $depText = if ($hasDep) { '◆ Deps Ready' } else { '◇ Needs Init' }
  $envCol = if ($hasEnv) { "$e[38;2;52;211;153m" } else { "$e[38;2;251;191;36m" }
  $depCol = if ($hasDep) { "$e[38;2;52;211;153m" } else { "$e[38;2;251;191;36m" }
  $sub = 'Academic OS · Student & Teacher Platform · RSIC Edition'
  $pulseDots = @('●','◉','●','○')

  try {
    [Console]::Write("$e[?25l$e[2J")
    $frame = 0
    while ($true) {
      if ([Console]::KeyAvailable) {
        $key = [Console]::ReadKey($true)
        $ch = $key.KeyChar
        if ($ch -eq '1') { exit 11 }
        if ($ch -eq '2') { exit 12 }
        if ($ch -eq '3') { exit 13 }
        if ($ch -eq '4') { exit 14 }
        if ($ch -eq '5') { exit 15 }
        if ($ch -eq '6') { exit 16 }
        if ($ch -eq '7') { exit 17 }
        if ($ch -eq '0' -or $ch -eq 'q' -or $ch -eq 'Q' -or $key.Key -eq [ConsoleKey]::Escape) { exit 10 }
      }

      $p = $frame * 0.032
      $sb = [System.Text.StringBuilder]::new("$e[H`n")
      $emblem = if (($frame % 12) -lt 6) { $stars } else { $starsAlt }
      for ($r = 0; $r -lt $emblem.Length; $r++) {
        [void]$sb.AppendLine("  " + (WaveText $emblem[$r] ($p + $r * 0.05) 0.015) + "$e[K")
      }
      [void]$sb.AppendLine("$e[K")
      for ($r = 0; $r -lt $wordLines.Length; $r++) {
        [void]$sb.AppendLine("  " + (WaveText $wordLines[$r] ($p + $r * 0.04) 0.011) + "$e[K")
      }
      [void]$sb.AppendLine("            " + (WaveText $sub ($p * 0.65) 0.012) + "$e[K")
      [void]$sb.AppendLine("$e[K")

      $bTop = LerpColor($p)
      $bMid = LerpColor($p + 0.18)
      $bBot = LerpColor($p + 0.36)
      $dot = $pulseDots[[math]::Floor($frame / 4) % $pulseDots.Length]
      $srvText = if ($isLive) { "$e[38;2;52;211;153m$dot ONLINE $e[0m" } else { (LerpColor($p + 0.1)) + "$dot STANDBY$e[0m" }
      $portPad = $port.PadRight(6)

      [void]$sb.AppendLine("  " + (WaveText ('╭' + ('─' * 72) + '╮') $p 0.012) + "$e[K")
      [void]$sb.AppendLine("  $bTop│$e[0m  " + (WaveText 'OPENEXAM AI' ($p + 0.2) 0.04) + " $e[38;2;148;163;184m· Control Deck$e[0m                 $srvText    $e[38;2;251;191;36mPort:$e[0m $e[38;2;56;189;248m$portPad$e[0m  $bTop│$e[0m$e[K")
      [void]$sb.AppendLine("  $bTop├" + ('─' * 72) + "┤$e[0m$e[K")
      [void]$sb.AppendLine("  $bMid│$e[0m  $envCol$envText$e[0m   $depCol$depText$e[0m   $e[38;2;100;116;139mURL:$e[0m $e[38;2;56;189;248mhttp://localhost:$port$e[0m              $bMid│$e[0m$e[K")
      [void]$sb.AppendLine("  $bMid├" + ('─' * 72) + "┤$e[0m$e[K")
      [void]$sb.AppendLine("  $bMid│$e[0m                                                                        $bMid│$e[0m$e[K")
      [void]$sb.AppendLine("  $bMid│$e[0m   $e[38;2;52;211;153m[1]$e[0m $e[1m$e[38;2;248;250;252mStart Dev Server$e[0m     $e[38;2;148;163;184mLaunch Vite + Express (Live Workspace)$e[0m      $bMid│$e[0m$e[K")
      [void]$sb.AppendLine("  $bMid│$e[0m   $e[38;2;248;113;113m[2]$e[0m $e[1m$e[38;2;248;250;252mStop Server$e[0m          $e[38;2;148;163;184mGracefully clear Port $port$e[0m                  $bMid│$e[0m$e[K")
      [void]$sb.AppendLine("  $bMid│$e[0m   $e[38;2;251;191;36m[3]$e[0m $e[1m$e[38;2;248;250;252mClean Restart$e[0m        $e[38;2;148;163;184mStop active process & relaunch fresh$e[0m        $bMid│$e[0m$e[K")
      [void]$sb.AppendLine("  $bBot│$e[0m   $e[38;2;192;132;252m[4]$e[0m $e[1m$e[38;2;248;250;252mProduction Build$e[0m     $e[38;2;148;163;184mType-check, bundle PWA & serve prod$e[0m         $bBot│$e[0m$e[K")
      [void]$sb.AppendLine("  $bBot│$e[0m   $e[38;2;56;189;248m[5]$e[0m $e[1m$e[38;2;248;250;252mSync Dependencies$e[0m    $e[38;2;148;163;184mInstall / update npm packages$e[0m               $bBot│$e[0m$e[K")
      [void]$sb.AppendLine("  $bBot│$e[0m   $e[38;2;2;132;199m[6]$e[0m $e[1m$e[38;2;248;250;252mUnblock Workspace$e[0m    $e[38;2;148;163;184mClear Windows security warning flags$e[0m        $bBot│$e[0m$e[K")
      [void]$sb.AppendLine("  $bBot│$e[0m   $e[38;2;251;113;133m[7]$e[0m $e[1m$e[38;2;248;250;252mReplay Intro FX$e[0m      $e[38;2;148;163;184mPlay aurora starfield boot animation$e[0m        $bBot│$e[0m$e[K")
      [void]$sb.AppendLine("  $bBot│$e[0m   $e[38;2;100;116;139m[0]$e[0m $e[38;2;100;116;139mExit Console$e[0m                                                     $bBot│$e[0m$e[K")
      [void]$sb.AppendLine("  $bBot│$e[0m                                                                        $bBot│$e[0m$e[K")
      [void]$sb.AppendLine("  " + (WaveText ('╰' + ('─' * 72) + '╯') ($p + 0.35) 0.012) + "$e[K")
      [void]$sb.AppendLine("$e[K")
      $arrow = @('▸','▹','▸','▪')[[math]::Floor($frame / 3) % 4]
      [void]$sb.AppendLine("  $bTop$arrow$e[0m " + (WaveText 'Press [1-7] or [0] to launch immediately...' $p 0.018) + "$e[K")

      [Console]::Write($sb.ToString())
      $frame++
      Start-Sleep -Milliseconds 65
    }
  } finally {
    [Console]::Write("$e[?25h$e[0m")
  }
}
#PS_FX_END
