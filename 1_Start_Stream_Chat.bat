@echo off
setlocal
set "ROOT_DIR=%~dp0"
set "APP_DIR=%ROOT_DIR%tiktok-chat-widget"

:: Auto-run first-time setup if local .venv is not installed yet
if not exist "%APP_DIR%\.venv\Scripts\pythonw.exe" (
    call "%ROOT_DIR%0_Setup_First_Time.bat" --no-pause
    if %ERRORLEVEL% NEQ 0 exit /b %ERRORLEVEL%
)

cd /d "%APP_DIR%"
if exist ".venv\Scripts\pythonw.exe" (
    start "" ".venv\Scripts\pythonw.exe" "launch_app.pyw" %*
    exit /b 0
)

where pythonw >nul 2>nul
if %ERRORLEVEL%==0 (
    start "" pythonw "launch_app.pyw" %*
    exit /b 0
)
start "" python "launch_app.pyw" %*
exit /b 0
