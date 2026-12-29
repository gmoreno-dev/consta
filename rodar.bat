@echo off
rem Prepara o Python na primeira vez e liga a API em http://localhost:8000/docs
rem O ambiente fica fora do projeto para o OneDrive nao sincronizar milhares de arquivos.
title Consta API
set "VENV=%LOCALAPPDATA%\consta-venv"
cd /d "%~dp0api"
if not exist "%VENV%\Scripts\python.exe" (
  echo Preparando pela primeira vez, leva um ou dois minutos...
  py -3.13 -m venv "%VENV%" || py -m venv "%VENV%" || python -m venv "%VENV%" || goto fim
)
"%VENV%\Scripts\python.exe" -m pip install -q --disable-pip-version-check -r requirements.txt || goto fim
"%VENV%\Scripts\python.exe" -m uvicorn app.main:app --reload
:fim
pause
