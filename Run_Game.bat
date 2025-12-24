@echo off
title Halo Impact 3D Desktop
echo Checking for Electron environment...

if not exist node_modules (
    echo [Installing dependencies] Running npm install...
    call npm install
)

echo [Starting Game] Running Electron...
call npm start

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Failed to start game. 
    echo Please make sure Node.js is installed correctly.
    pause
)