@echo off
chcp 65001 >nul
title DECLIC - jury en ligne
setlocal
cd /d "%~dp0..\.."
set "PY=work\env\Scripts\python.exe"
if not exist "%PY%" goto missing
if not exist "release\release.json" goto missing
set "PROBE="
if exist "work\controle-piano.wav" set "PROBE=--probe work\controle-piano.wav"
set "MODE="
set /a TRIES=0
:start
"%PY%" -I -B -X utf8 "release\deploy\online.py" --folder en-ligne --runtime-source stage\runtime --cloudflared work\cloudflared.exe %PROBE% %MODE%
if "%errorlevel%"=="0" exit /b 0
set "MODE=--resume"
if "%errorlevel%"=="75" goto start
set /a TRIES+=1
if %TRIES% geq 6 goto failed
echo Relance automatique %TRIES%/6 dans 10 secondes.
timeout /t 10 /nobreak >nul
goto start
:missing
echo Version preparee ou environnement introuvable. Voir deploy\RUNBOOK.md.
pause
exit /b 1
:failed
echo Arret apres six echecs. Utilise Jury-Local.cmd et consulte en-ligne\journal.log.
pause
exit /b 1
