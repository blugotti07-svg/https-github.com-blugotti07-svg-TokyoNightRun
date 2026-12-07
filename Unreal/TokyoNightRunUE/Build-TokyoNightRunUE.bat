@echo off
setlocal EnableExtensions

set "PROJECT_DIR=%~dp0"
set "PROJECT=%PROJECT_DIR%TokyoNightRunUE.uproject"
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
if errorlevel 1 exit /b %errorlevel%

if /I "%~1"=="package" (
  if not exist "%PROJECT_DIR%Content\Maps\TNR_Tokyo_WP.umap" (
    echo ERROR: The playable World Partition map is not present.
    echo Create and save Content\Maps\TNR_Tokyo_WP.umap in Unreal Editor before packaging.
    exit /b 4
  )
  echo Packaging the Windows development build...
  call "%UE_ROOT%\Engine\Build\BatchFiles\RunUAT.bat" BuildCookRun -project="%PROJECT%" -noP4 -platform=Win64 -clientconfig=Development -build -cook -stage -pak -archive -archivedirectory="%PROJECT_DIR%Builds\Win64" -utf8output
  if errorlevel 1 exit /b %errorlevel%
)

echo Unreal Editor target build completed successfully.
exit /b 0
