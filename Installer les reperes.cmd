@echo off
setlocal
cd /d "%~dp0"
set "PY=%DECLIC_PYTHON%"
if not defined PY if exist ".declic-python" set /p PY=<".declic-python"
if not defined PY if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
if not defined PY set "PY=python"
echo Installation des reperes MediaPipe depuis Google. Aucune capture ni donnee envoyee.
"%PY%" -I -B -X utf8 scripts\install_atelier.py "%USERPROFILE%\Downloads" --fetch-landmarks
if errorlevel 1 echo Installation incomplete. Verifie ta connexion ou les archives disponibles.
pause
