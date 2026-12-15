@echo off
setlocal EnableExtensions

set "PROJECT_DIR=%~dp0"
set "PROJECT=%PROJECT_DIR%TokyoNightRunUE.uproject"
set "PACKAGE_CONFIG=Development"
set "OUTPUT_DIR=Builds\Win64\Development"
if /I "%~1"=="shipping" (
  set "PACKAGE_CONFIG=Shipping"
  set "OUTPUT_DIR=Builds\Win64\Shipping"
)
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
call "%UE_ROOT%\Engine\Build\BatchFiles\Build.bat" TokyoNightRunUEEditor Win64 Development "%PROJECT%" -WaitMutex -NoHotReloadFromIDE -UTF8Output
if errorlevel 1 exit /b 1

if /I "%~1"=="package" goto package_game
if /I "%~1"=="shipping" goto package_game

echo Unreal Editor target build completed successfully.
echo Use "%~nx0 package" for a Development package after the playable map is authored.
echo Use "%~nx0 shipping" for a Shipping package after release validation is complete.
exit /b 0

:package_game
if not exist "%PROJECT_DIR%Content\Maps\TNR_Tokyo_WP.umap" (
  echo ERROR: The playable World Partition map is not present.
  echo Create and save Content\Maps\TNR_Tokyo_WP.umap in Unreal Editor before packaging.
  exit /b 4
)

echo Packaging Win64 %PACKAGE_CONFIG% build...
call "%UE_ROOT%\Engine\Build\BatchFiles\RunUAT.bat" BuildCookRun -project="%PROJECT%" -noP4 -platform=Win64 -clientconfig=%PACKAGE_CONFIG% -build -cook -stage -pak -archive -prereqs -archivedirectory="%PROJECT_DIR%%OUTPUT_DIR%" -utf8output
if errorlevel 1 exit /b 1

echo Win64 %PACKAGE_CONFIG% package archived to "%PROJECT_DIR%%OUTPUT_DIR%".
exit /b 0
