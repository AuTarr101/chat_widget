@echo off
title TikTok Live Chat Overlay
cd /d "%~dp0"
echo Starting TikTok Live Chat Overlay...
start "" http://127.0.0.1:8000/
python run.py --overlay
pause
