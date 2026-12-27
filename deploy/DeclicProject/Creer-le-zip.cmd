@echo off
rem Prepare DeclicProject.zip, a cote de ce dossier, pret a envoyer.
chcp 65001 >nul
title DECLIC - creer le zip
cd /d "%~dp0"
if not exist "python\python.exe" (echo Dossier incomplet. & pause & exit /b 1)
"python\python.exe" -I -B -X utf8 "outils\creer_zip.py"
pause
