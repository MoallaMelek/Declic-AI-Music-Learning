@echo off
rem Lance par DECLIC-En-ligne.cmd. Garder cette fenetre ouverte : la fermer coupe l'acces en ligne.
chcp 65001 >nul
title DECLIC en ligne - garder cette fenetre ouverte
setlocal
cd /d "%~dp0.."
set "MODE="
set /a TRIES=0
:start
"python\python.exe" -I -B -X utf8 "app\deploy\online.py" --folder progres --cloudflared outils\cloudflared.exe --probe outils\controle-piano.wav %MODE%
if "%errorlevel%"=="0" exit /b 0
set "MODE=--resume"
if "%errorlevel%"=="75" goto start
set /a TRIES+=1
if %TRIES% geq 6 goto failed
echo Relance automatique %TRIES%/6 dans 10 secondes.
timeout /t 10 /nobreak >nul
goto start
:failed
echo Arret apres six echecs. Utilise DECLIC.cmd, qui marche sans Internet.
pause
exit /b 1
