@echo off
REM Install the NIDS agent as a Windows scheduled task that runs at boot
REM as SYSTEM (needed for raw-socket access via Npcap).
REM
REM Usage:
REM   install_windows.bat <path-to-exe> <server-url> <api-key> [iface]
REM
REM Must be run from an elevated (Administrator) Command Prompt.
setlocal

if "%~1"=="" goto :usage
if "%~2"=="" goto :usage
if "%~3"=="" goto :usage

net session >nul 2>&1
if errorlevel 1 (
    echo [-] Please run this script as Administrator.
    exit /b 1
)

set "BINARY=%~1"
set "URL=%~2"
set "KEY=%~3"
set "IFACE=%~4"

set "INSTALL_DIR=%PROGRAMFILES%\NIDS Agent"
set "DATA_DIR=%PROGRAMDATA%\NIDS Agent"
set "BIN=%INSTALL_DIR%\nids-agent.exe"
set "CONFIG=%DATA_DIR%\nids-config.json"
set "TASK_NAME=NIDS Agent"

if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"
if not exist "%DATA_DIR%"   mkdir "%DATA_DIR%"

copy /Y "%BINARY%" "%BIN%" >nul
if errorlevel 1 (
    echo [-] Failed to copy binary to %BIN%
    exit /b 2
)

REM Build the JSON config
(
  echo {
  echo   "serverUrl": "%URL%",
  echo   "apiKey": "%KEY%"
  if not "%IFACE%"=="" echo   ,"iface": "%IFACE%"
  echo }
) > "%CONFIG%"

REM Remove old task if present
schtasks /Delete /TN "%TASK_NAME%" /F >nul 2>&1

REM Register the task: SYSTEM account, at system startup, no time limit, restart on failure
schtasks /Create ^
  /TN "%TASK_NAME%" ^
  /TR "\"%BIN%\"" ^
  /SC ONSTART ^
  /RU SYSTEM ^
  /RL HIGHEST ^
  /F ^
  /IT ^
  /NP

if errorlevel 1 (
    echo [-] Failed to register scheduled task.
    exit /b 3
)

REM Start it now too
schtasks /Run /TN "%TASK_NAME%" >nul

echo.
echo [+] NIDS agent installed.
echo     Binary:    %BIN%
echo     Config:    %CONFIG%
echo     Task:      %TASK_NAME% (runs at boot as SYSTEM)
echo     Stop:      schtasks /End /TN "%TASK_NAME%"
echo     Uninstall: schtasks /Delete /TN "%TASK_NAME%" /F
goto :eof

:usage
echo Usage: install_windows.bat ^<path-to-exe^> ^<server-url^> ^<api-key^> [iface]
echo Example: install_windows.bat nids-agent-windows.exe http://192.168.1.10 abc123
exit /b 1
