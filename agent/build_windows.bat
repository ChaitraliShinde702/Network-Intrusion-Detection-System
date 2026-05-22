@echo off
REM Build the NIDS agent binary for Windows.
REM Run on a Windows host with Python 3.10+ installed.
REM Produces: dist\nids-agent-windows.exe
setlocal

cd /d "%~dp0"

where python >nul 2>&1
if errorlevel 1 (
    echo [-] python not found. Install from https://python.org and re-run.
    exit /b 1
)

python -m venv .venv-build
call .venv-build\Scripts\activate.bat

python -m pip install --upgrade pip
pip install -r requirements.txt
pip install pyinstaller

if exist build rmdir /s /q build
if exist dist rmdir /s /q dist

pyinstaller nids_agent.spec
if errorlevel 1 exit /b 1

move dist\nids-agent.exe dist\nids-agent-windows.exe

echo.
echo [+] Built: agent\dist\nids-agent-windows.exe
echo     Drop this file into the backend container's binaries dir
echo     (host: ./agent/dist) and the download button will work.
echo.
echo     Direct run:
echo       dist\nids-agent-windows.exe --url http://SERVER:8080 --key YOUR_API_KEY
endlocal
