@echo off
setlocal
cd /d "%~dp0"
title DECLIC - Jury - profils temporaires
echo Demonstration locale - les profils de cette fenetre sont temporaires.
echo Fermez cette console apres la presentation. Utilisez Pupitre.cmd pour vos profils habituels.
set "DECLIC_OMR_ROOT=%~dp0runtime\producers\omr-original"
set "DECLIC_ALLOWED_HOSTS="
call "%~dp0Lancer VERSION FINALE.cmd" --jury --port 8950 %*
exit /b %errorlevel%
