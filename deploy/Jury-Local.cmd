@echo off
chcp 65001 >nul
title DECLIC - jury local
setlocal
cd /d "%~dp0..\.."
set "PY=work\env\Scripts\python.exe"
if not exist "%PY%" goto old
if not exist "release\release.json" goto old
"%PY%" -I -B -X utf8 "release\deploy\online.py" --local --folder en-local --runtime-source stage\runtime
if "%errorlevel%"=="0" exit /b 0
echo La version amelioree ne demarre pas. Retour a la version stable.
:old
"work\env\Scripts\python.exe" -I -B "stage\deploy\present.py"
if errorlevel 1 pause
