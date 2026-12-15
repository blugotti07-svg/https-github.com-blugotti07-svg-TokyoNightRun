@echo off
setlocal EnableExtensions
set "PROJECT_DIR=%~dp0"
set "PROJECT=%PROJECT_DIR%TokyoNightRunUE.uproject"
set "CONFIG=Development"
set "OUTPUT=Builds\Android\Development"
if /I "%~1"=="shipping" (set "CONFIG=Shipping"& set "OUTPUT=Builds\Android\Shipping")
if not defined UE_ROOT set "UE_ROOT=C:\Program Files\Epic Games\UE_5.7"
if not exist "%PROJECT%" (echo ERROR: Unreal project not found.& exit /b 2)
if not exist "%UE_ROOT%\Engine\Build\BatchFiles\RunUAT.bat" (echo ERROR: Unreal Engine 5.7 UAT not found.& exit /b 3)
if not exist "%PROJECT_DIR%Content\Maps\TNR_Tokyo_WP.umap" (echo ERROR: Authored playable map Content\Maps\TNR_Tokyo_WP.umap is required.& exit /b 4)
echo Packaging native Android ARM64 ASTC build (%CONFIG%)...
call "%UE_ROOT%\Engine\Build\BatchFiles\RunUAT.bat" BuildCookRun -project="%PROJECT%" -noP4 -platform=Android -cookflavor=ASTC -clientconfig=%CONFIG% -build -cook -stage -pak -archive -prereqs -archivedirectory="%PROJECT_DIR%%OUTPUT%" -utf8output
if errorlevel 1 exit /b 1
echo Android package archived to "%PROJECT_DIR%%OUTPUT%".
echo Confirm APK/AAB format, signing and install on physical Samsung and Xiaomi/Redmi devices before release.
exit /b 0
