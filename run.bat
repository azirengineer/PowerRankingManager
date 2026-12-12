@echo off
rem Start Power Ranking without typing "python".
rem   Double-click this file, or in a terminal:  .\run
rem   Extra options are passed on, e.g.:          .\run --reset-admin-password admin
cd /d "%~dp0"
python run.py %*
if errorlevel 1 if "%~1"=="" pause
