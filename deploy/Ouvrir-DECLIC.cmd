@echo off
rem Ouvre l'adresse actuelle de DECLIC, qui change apres une coupure Internet. Demarre l'application si elle est arretee.
title DECLIC - ouverture
cd /d "%~dp0..\.."
set /a N=0
:look
powershell -NoProfile -Command "try{$s=Get-Content -Raw -Encoding UTF8 'en-ligne\statut.json'|ConvertFrom-Json; if((Get-Process -Id $s.pid -ErrorAction Stop).ProcessName -notlike 'python*'){exit 2}; if($s.etat -eq 'en ligne' -and $s.adresse -like 'https://*.trycloudflare.com'){Start-Process $s.adresse; Start-Process notepad 'en-ligne\ACCES-PRIVE.txt'; exit 0}; exit 1}catch{exit 2}"
if "%errorlevel%"=="0" exit /b 0
if "%errorlevel%"=="2" if %N%==0 start "" "jury\deploy\Jury-Internet.cmd"
set /a N+=1
if %N% geq 40 goto failed
echo DECLIC se prepare...
timeout /t 3 /nobreak >nul
goto look
:failed
echo Pas d'adresse disponible. Verifie Internet, ou lance Jury-Local.cmd.
pause
