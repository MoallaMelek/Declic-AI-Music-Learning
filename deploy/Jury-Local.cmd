@echo off
setlocal
cd /d "%~dp0..\.."
if not exist "work\env\Scripts\python.exe" goto missing
if not exist "stage\deploy\present.py" goto missing
"work\env\Scripts\python.exe" -I -B "stage\deploy\present.py"
if not errorlevel 1 exit /b 0
echo Startup or runtime failure. Retrying once with a fresh isolated session.
timeout /t 4 /nobreak >nul
"work\env\Scripts\python.exe" -I -B "stage\deploy\present.py"
if not errorlevel 1 exit /b 0
:missing
echo Check the environment and stage using deploy\RUNBOOK.md.
pause
exit /b 1
