@echo off
setlocal EnableExtensions
title TikTok Live Chat Overlay — First-Time Setup

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"
set "APP_DIR=%ROOT_DIR%\tiktok-chat-widget"
set "VENV_DIR=%APP_DIR%\.venv"
set "VENV_PY=%VENV_DIR%\Scripts\python.exe"
set "VENV_PYW=%VENV_DIR%\Scripts\pythonw.exe"

echo.
echo ================================================================
echo   TikTok Live Chat Overlay - First-Time Setup
echo ================================================================
echo.

if not exist "%APP_DIR%\run.py" (
    echo [ERROR] Could not find tiktok-chat-widget\run.py.
    echo Please extract the entire ZIP folder first before running this script.
    echo.
    pause
    exit /b 1
)

:: 1. Find a real Python 3 installation (avoids Windows Store stub)
set "PY_CMD="
call :FIND_PYTHON
if defined PY_CMD goto :HAVE_PYTHON

echo [1/4] Python 3 was not found on this PC.
where winget >nul 2>nul
if %ERRORLEVEL%==0 (
    echo Installing Python 3.12 automatically via Windows Package Manager...
    echo (This may take 1-2 minutes. Please wait...)
    winget install --id Python.Python.3.12 -e --source winget --accept-package-agreements --accept-source-agreements
    echo.
    call :FIND_PYTHON
)

if not defined PY_CMD (
    echo.
    echo [ACTION NEEDED] Please install Python 3.12 from python.org:
    echo   1. Opening https://www.python.org/downloads/ in your browser...
    echo   2. In the installer, CHECK "Add python.exe to PATH" at the bottom.
    echo   3. After installing, double-click 0_Setup_First_Time.bat again.
    echo.
    start "" "https://www.python.org/downloads/"
    pause
    exit /b 1
)

:HAVE_PYTHON
echo [1/4] Using Python: %PY_CMD%

:: 2. Create local virtual environment
if not exist "%VENV_PY%" (
    echo [2/4] Creating local environment in tiktok-chat-widget\.venv ...
    %PY_CMD% -m venv "%VENV_DIR%"
    if %ERRORLEVEL% NEQ 0 (
        echo [ERROR] Failed to create Python virtual environment.
        pause
        exit /b 1
    )
) else (
    echo [2/4] Local environment already exists.
)

:: 3. Install required Python packages
echo [3/4] Installing required packages (PySide6, TikTokLive, aiohttp, websockets)...
echo       First-time install takes about 1-2 minutes.
"%VENV_PY%" -m pip install --upgrade pip --quiet
"%VENV_PY%" -m pip install -r "%APP_DIR%\requirements.txt"
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Package installation failed. Check your internet connection and try again.
    pause
    exit /b 1
)

:: 4. Download portable cloudflared for Transparent Link (optional if already present)
if not exist "%APP_DIR%\bin\cloudflared.exe" (
    echo [4/4] Downloading Cloudflare Tunnel helper for Transparent Link...
    if not exist "%APP_DIR%\bin" mkdir "%APP_DIR%\bin"
    powershell -NoProfile -ExecutionPolicy Bypass -Command ^
        "try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile '%APP_DIR%\bin\cloudflared.exe' -UseBasicParsing } catch { Write-Host '[WARN] Could not download cloudflared.exe automatically.' }"
) else (
    echo [4/4] Cloudflare Tunnel helper already installed.
)

:: 5. Generate local TikTok Live Chat.lnk shortcut with puppy icon for THIS PC
echo Creating "TikTok Live Chat" shortcut with app icon...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$sh = New-Object -ComObject WScript.Shell; $lnk = $sh.CreateShortcut('%ROOT_DIR%\TikTok Live Chat.lnk'); $lnk.TargetPath = '%VENV_PYW%'; $lnk.Arguments = '\"%APP_DIR%\launch_app.pyw\"'; $lnk.WorkingDirectory = '%APP_DIR%'; $lnk.IconLocation = '%APP_DIR%\assets\app-icon.ico,0'; $lnk.Description = 'Launch TikTok Live Chat Overlay'; $lnk.Save()"

echo.
echo ================================================================
echo   Setup Complete!
echo   You can now launch anytime with "TikTok Live Chat"
echo   or "1_Start_Stream_Chat.bat".
echo ================================================================
echo.
if /I "%~1"=="--no-pause" exit /b 0
pause
exit /b 0

:FIND_PYTHON
:: Check py launcher first
py -3 -c "import sys; assert sys.version_info >= (3, 10)" >nul 2>nul
if %ERRORLEVEL%==0 (
    set "PY_CMD=py -3"
    exit /b 0
)
:: Check python on PATH (verifying it's not the Windows Store stub)
python -c "import sys; assert sys.version_info >= (3, 10)" >nul 2>nul
if %ERRORLEVEL%==0 (
    set "PY_CMD=python"
    exit /b 0
)
:: Check standard per-user install locations
for %%V in (313 312 311 310) do (
    if exist "%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe" (
        "%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe" -c "import sys" >nul 2>nul
        if %ERRORLEVEL%==0 (
            set "PY_CMD=\"%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe\""
            exit /b 0
        )
    )
)
exit /b 1
