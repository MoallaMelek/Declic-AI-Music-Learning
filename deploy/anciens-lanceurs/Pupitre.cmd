@echo off
setlocal
cd /d "%~dp0"
rem Keep this local installation attached to its own profile store.
set "DECLIC_LEARNING_DB=%~dp0runtime\learning.sqlite"
set "DECLIC_OMR_ROOT=%~dp0runtime\producers\omr-original"
set "DECLIC_ALLOWED_HOSTS="
call "%~dp0Lancer VERSION FINALE.cmd" %*
exit /b %errorlevel%
