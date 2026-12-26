@echo off
rem Double-click to play. Keep this window open while you play; closing it stops the game server.
title Shadow of Chicago
cd /d "%~dp0"
node server.mjs --open
if errorlevel 1 pause
