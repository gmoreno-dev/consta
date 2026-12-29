@echo off
rem Prepara tudo na primeira vez, liga a API em outra janela e abre o site em http://localhost:5173
rem O Python fica fora do projeto para o OneDrive nao sincronizar milhares de arquivos.
title Consta site
set "VENV=%LOCALAPPDATA%\consta-venv"
cd /d "%~dp0api"
if not exist "%VENV%\Scripts\python.exe" (
  echo Preparando o Python pela primeira vez, leva um ou dois minutos...
  py -3.13 -m venv "%VENV%" || py -m venv "%VENV%" || python -m venv "%VENV%" || goto fim
)
"%VENV%\Scripts\python.exe" -m pip install -q --disable-pip-version-check -r requirements.txt || goto fim
"%VENV%\Scripts\python.exe" migrate.py || goto fim
start "Consta API" "%VENV%\Scripts\python.exe" -m uvicorn app.main:app --reload
cd /d "%~dp0web"
echo Preparando o site...
call npm install --no-fund --no-audit || goto fim
call npm run dev -- --open
:fim
pause
