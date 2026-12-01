@echo off
title Release App Management Server
echo Starting Release App Management on http://localhost:8080 ...
start "" http://localhost:8080
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8080
pause
