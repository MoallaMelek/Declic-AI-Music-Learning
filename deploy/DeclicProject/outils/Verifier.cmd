@echo off
rem Controle que tout est la et que chaque module se charge. Ne change rien.
chcp 65001 >nul
title DECLIC - verification
cd /d "%~dp0.."
"python\python.exe" -I -B -X utf8 "outils\verifier.py"
pause
