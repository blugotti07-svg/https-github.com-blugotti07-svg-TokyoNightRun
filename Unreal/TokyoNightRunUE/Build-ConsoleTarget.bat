@echo off
setlocal EnableExtensions

set "PROJECT_DIR=%~dp0"
set "PROJECT=%PROJECT_DIR%TokyoNightRunUE.uproject"
if not defined UE_ROOT set "UE_ROOT=C:\Program Files\Epic Games\UE_5.7"
set "REQUESTED=%~1"
set "UE_PLATFORM="

if not exist "%PROJECT%" (
  echo ERROR: Project descriptor not found: "%PROJECT%"
  exit /b 2
)
if not exist "%UE_ROOT%\Engine\Build\BatchFiles\RunUAT.bat" (
  echo ERROR: Unreal Engine 5.7 was not found at "%UE_ROOT%"
  echo Set UE_ROOT to your Unreal Engine 5.7 installation directory.
  exit /b 3
)
if not exist "%PROJECT_DIR%Content\Maps\TNR_Tokyo_WP.umap" (
  echo ERROR: The playable World Partition map is not present.
  echo Create Content\Maps\TNR_Tokyo_WP.umap in Unreal Editor before packaging.
  exit /b 4
)

if /I "%REQUESTED%"=="Switch2" (
  set "UE_PLATFORM=Switch2"
  if not exist "%UE_ROOT%\Engine\Platforms\Switch2" (
    echo ERROR: Switch 2 platform extension is missing.
    echo Obtain approved Nintendo access and the matching UE 5.7 platform files first.
    exit /b 5
  )
) else if /I "%REQUESTED%"=="PS5" (
  set "UE_PLATFORM=PS5"
  if not exist "%UE_ROOT%\Engine\Platforms\PS5" (
    echo ERROR: PS5 platform extension is missing.
    echo Obtain approved PlayStation Partners access and the matching UE 5.7 platform files first.
    exit /b 5
  )
) else if /I "%REQUESTED%"=="Xbox" (
  set "UE_PLATFORM=XSX"
  if not exist "%UE_ROOT%\Engine\Platforms\GDK\GDK_SDK.json" (
    echo ERROR: Xbox GDK platform extension or SDK configuration is missing.
    echo Obtain approved ID@Xbox access and the matching UE 5.7 GDK extensions first.
    exit /b 5
  )
) else (
  echo Usage: Build-ConsoleTarget.bat Switch2^|PS5^|Xbox
  echo Xbox target XSX covers both Series S and Series X; use their device profiles for different budgets.
  exit /b 6
)

echo Packaging Tokyo Night Run for %UE_PLATFORM%...
call "%UE_ROOT%\Engine\Build\BatchFiles\RunUAT.bat" BuildCookRun -project="%PROJECT%" -noP4 -platform=%UE_PLATFORM% -clientconfig=Development -build -cook -stage -pak -archive -archivedirectory="%PROJECT_DIR%Builds\%UE_PLATFORM%" -utf8output
if errorlevel 1 exit /b %errorlevel%

echo Console package pipeline completed for %UE_PLATFORM%.
echo This is a development package only; certification and release submission remain separate.
exit /b 0
