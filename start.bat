@echo off
title VOLLEYDATA v0.1
cd /d "%~dp0"
if not exist node_modules (
  echo Installing VOLLEYDATA requirements for the first run...
  call npm install
  if errorlevel 1 (
    echo.
    echo INSTALLATION FAILED. Make sure Node.js is installed and internet is available.
    pause
    exit /b 1
  )
)
echo.
echo Starting VOLLEYDATA...
echo When VITE is ready, open the Local URL shown below in your browser.
echo Keep this window open while using VOLLEYDATA.
echo.
call npm run dev
pause
