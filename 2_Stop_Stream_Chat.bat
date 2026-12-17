@echo off
chcp 65001 >nul
title Stop TikTok Live Chat Overlay

echo Stopping TikTok Live Chat Overlay and local server...
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='python.exe' OR Name='pythonw.exe'\" | Where-Object { $_.CommandLine -like '*overlay.py*' -or $_.CommandLine -like '*run.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"

echo.
echo ========================================================
echo   All done! Stream chat overlay & server stopped.
echo   配信チャットとサーバーを安全に終了しました。
echo ========================================================
echo.
timeout /t 3 /nobreak >nul
exit /b 0
