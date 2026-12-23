@echo off
cd /d "%~dp0..\.."
for %%D in (en-ligne en-local) do if exist "%%D\commandes" type nul > "%%D\commandes\arreter"
echo Arret demande. Le lien public et toutes les sessions se ferment en quelques secondes.
timeout /t 4 >nul
