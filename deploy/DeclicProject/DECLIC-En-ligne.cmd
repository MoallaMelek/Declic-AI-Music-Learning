@echo off
rem Met DECLIC en ligne depuis cet ordinateur, puis ouvre son adresse et le code d'acces.
title DECLIC - en ligne
cd /d "%~dp0"
if not exist "python\python.exe" goto missing
if not exist "outils\cloudflared.exe" goto missing
set /a N=0
:look
powershell -NoProfile -Command "try{$s=Get-Content -Raw -Encoding UTF8 'progres\statut.json'|ConvertFrom-Json; if((Get-Process -Id $s.pid -ErrorAction Stop).ProcessName -notlike 'python*'){exit 2}; if($s.etat -eq 'en ligne' -and $s.adresse -like 'https://*.trycloudflare.com'){Start-Process $s.adresse; Start-Process notepad 'progres\ACCES-PRIVE.txt'; exit 0}; exit 1}catch{exit 2}"
if "%errorlevel%"=="0" exit /b 0
if "%errorlevel%"=="2" if %N%==0 start "DECLIC en ligne" "outils\serveur-en-ligne.cmd"
set /a N+=1
if %N% geq 40 goto failed
echo DECLIC se met en ligne...
timeout /t 3 /nobreak >nul
goto look
:failed
echo Pas d'adresse disponible. Verifie Internet, ou lance DECLIC.cmd, qui marche sans Internet.
pause
exit /b 1
:missing
echo.
echo   Il manque des fichiers. Decompresse tout le zip : clic droit, "Extraire tout".
echo.
pause
exit /b 1
