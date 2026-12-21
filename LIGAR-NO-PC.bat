@echo off
chcp 65001 >nul
title Super Bomberman 5 Online Port
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Falta instalar o Node.js ^(gratis, so uma vez^).
  echo  Vou abrir a pagina dele: baixe a versao LTS, instale
  echo  apertando "Next" ate o fim e depois clique neste arquivo de novo.
  echo.
  start "" https://nodejs.org/pt-br/download
  pause
  exit /b
)

echo.
echo  ============================================
echo   Super Bomberman 5 Online Port
echo  ============================================
echo.
set "CODIGO="
set /p "CODIGO=Digite o codigo de entrada do site (Enter = BOMBER5): "
if "%CODIGO%"=="" set "CODIGO=BOMBER5"
set "SITE_CODE=%CODIGO%"
set "PORT=8080"

echo.
echo  Ligando... o endereco pro celular/iPhone/TV vai aparecer aqui embaixo.
echo  Passe esse endereco + o codigo pra quem for jogar no mesmo Wi-Fi.
echo  Se o Windows perguntar do firewall, clique em "Permitir acesso".
echo.
start "" http://localhost:8080
node server.js
echo.
echo  Servidor desligado.
pause
