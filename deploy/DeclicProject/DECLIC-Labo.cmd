@echo off
rem Ouvre le laboratoire : modeles, mesures, protocoles.
title DECLIC - laboratoire
setlocal
cd /d "%~dp0"
if not exist "python\python.exe" goto missing
if not exist "app\deploy\local.py" goto missing
echo.
echo   DECLIC demarre. La premiere fois, compte jusqu'a une minute.
echo.
"python\python.exe" -I -B -X utf8 "app\deploy\local.py" --online progres --labo-folder progres\laboratoire --labo
if errorlevel 1 pause
exit /b 0
:missing
echo.
echo   Il manque des fichiers a cote de ce lanceur.
echo   Si tu l'as ouvert depuis le zip : ferme, fais un clic droit sur le zip,
echo   puis "Extraire tout", et relance ce fichier dans le dossier extrait.
echo.
pause
exit /b 1
