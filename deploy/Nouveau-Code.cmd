@echo off
cd /d "%~dp0..\.."
for %%D in (en-ligne en-local) do if exist "%%D\commandes" type nul > "%%D\commandes\revoquer"
echo Sessions fermees. Le nouveau code est dans en-ligne\ACCES-PRIVE.txt
timeout /t 4 >nul
