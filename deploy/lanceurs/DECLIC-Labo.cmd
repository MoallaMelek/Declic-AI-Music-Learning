@echo off
chcp 65001 >nul
title DECLIC - laboratoire
setlocal
cd /d "%~dp0"
set "PY=work\env\Scripts\python.exe"
if not exist "%PY%" goto missing
if not exist "release\deploy\local.py" goto missing
"%PY%" -I -B -X utf8 "release\deploy\local.py" --online en-ligne --runtime-source stage\runtime --labo --labo-folder laboratoire
if errorlevel 1 pause
exit /b 0
:missing
echo Version preparee introuvable. Voir jury\deploy\RUNBOOK.md.
pause
exit /b 1
