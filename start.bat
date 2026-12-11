@echo off
cd /d "%~dp0"
where py >nul 2>nul && (py -3 serve.py --open) || (python serve.py --open)
pause
