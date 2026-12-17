@echo off
cd /d "%~dp0tiktok-chat-widget"
if exist ".venv\Scripts\pythonw.exe" (
    start "" ".venv\Scripts\pythonw.exe" "launch_app.pyw" %*
    exit /b 0
)
if exist "..\.venv\Scripts\pythonw.exe" (
    start "" "..\.venv\Scripts\pythonw.exe" "launch_app.pyw" %*
    exit /b 0
)
where pythonw >nul 2>nul
if %ERRORLEVEL%==0 (
    start "" pythonw "launch_app.pyw" %*
    exit /b 0
)
start "" python "launch_app.pyw" %*
exit /b 0
