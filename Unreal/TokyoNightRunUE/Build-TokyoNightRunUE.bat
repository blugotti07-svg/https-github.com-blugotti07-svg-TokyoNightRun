@echo off
setlocal EnableExtensions EnableDelayedExpansion

set "PROJECT_DIR=%~dp0"
set "PROJECT=%PROJECT_DIR%TokyoNightRunUE.uproject"
set "MODE=editor"
set "CONFIG=Development"
if /I "%~1"=="package" set "MODE=package"
if /I "%~1"=="shipping" (
  set "MODE=package"
  set "CONFIG=Shipping"
)
if /I "%~2"=="Shipping" set "CONFIG=Shipping"
if not defined UE_ROOT set "UE_ROOT=C:\Program Files\Epic Games\UE_5.7"

if not exist "%PROJECT%" (
  echo ERROR: Project descriptor not found: "%PROJECT%"
  exit /b 2
)
if not exist "%UE_ROOT%\Engine\Build\BatchFiles\Build.bat" (
  echo ERROR: Unreal Engine 5.7 was not found at "%UE_ROOT%"
  echo Set UE_ROOT to your Unreal Engine 5.7 installation directory.
  exit /b 3
)

echo Building TokyoNightRunUEEditor with Unreal Engine 5.7...
call "%UE_ROOT%\Engine\Build\BatchFiles\Build.bat" TokyoNightRunUEEditor Win64 Development "%PROJECT%" -WaitMutex -NoHotReloadFromIDE
if errorlevel 1 exit /b 1

if /I "%MODE%"=="package" (
  if not exist "%PROJECT_DIR%Content\Maps\TNR_Tokyo_WP.umap" (
    echo ERROR: The playable World Partition map is not present.
    echo Create and save Content\Maps\TNR_Tokyo_WP.umap in Unreal Editor before packaging.
    echo Packaging is intentionally blocked rather than creating a blank downloadable app.
    exit /b 4
  )
  set "OUT_DIR=%PROJECT_DIR%Builds\Win64\%CONFIG%"
  echo Packaging the Windows %CONFIG% build...
  call "%UE_ROOT%\Engine\Build\BatchFiles\RunUAT.bat" BuildCookRun -project="%PROJECT%" -noP4 -platform=Win64 -clientconfig=%CONFIG% -build -cook -stage -pak -archive -archivedirectory="!OUT_DIR!" -utf8output
  if errorlevel 1 exit /b 5

  echo Writing SHA-256 build manifest...
  powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$ErrorActionPreference='Stop'; $root=(Resolve-Path -LiteralPath '!OUT_DIR!').Path; $files=@(Get-ChildItem -LiteralPath $root -File -Recurse | Where-Object { $_.Name -ne 'manifest.json' });" ^
    "$executables=@($files | Where-Object { $_.Extension -eq '.exe' }); if ($executables.Count -eq 0) { throw 'No packaged Windows executable found in archive.' };" ^
    "$entries=@($files | ForEach-Object { [pscustomobject]@{ path=$_.FullName.Substring($root.Length+1); sizeBytes=$_.Length; sha256=(Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash } });" ^
    "$manifest=[pscustomobject]@{ product='Tokyo Night Run'; engine='Unreal Engine 5.7'; platform='Win64'; configuration='%CONFIG%'; createdUtc=[DateTime]::UtcNow.ToString('o'); files=$entries };" ^
    "$manifest | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $root 'manifest.json') -Encoding UTF8"
  if errorlevel 1 exit /b 6
  echo Windows package and SHA-256 manifest created at:
  echo !OUT_DIR!
)

echo Unreal Editor target build completed successfully.
if /I "%MODE%"=="package" echo NOTE: Packaging success still requires clean-machine launch and gameplay QA.
exit /b 0
