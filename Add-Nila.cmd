@echo off
setlocal EnableExtensions
set "src="
set "dst="
set "oldweb="
set "olddb="
set "tool=/tmp/variworks-nila-%RANDOM%-%RANDOM%.py"
echo Checking the two running local VariWorks installations...
for /f "tokens=1" %%i in ('docker ps --filter "label=com.docker.compose.service=api" --filter "label=com.docker.compose.project=variworks-nila" --format "{{.ID}} {{.Ports}}" ^| findstr /L /C:":8011->8000/tcp"') do set "src=%%i"
for /f "tokens=1" %%i in ('docker ps --filter "label=com.docker.compose.service=api" --format "{{.ID}} {{.Ports}}" ^| findstr /L /C:":8000->8000/tcp"') do set "dst=%%i"
for /f "tokens=1" %%i in ('docker ps --filter "label=com.docker.compose.service=web" --filter "label=com.docker.compose.project=variworks-nila" --format "{{.ID}}"') do set "oldweb=%%i"
for /f "tokens=1" %%i in ('docker ps --filter "label=com.docker.compose.service=db" --filter "label=com.docker.compose.project=variworks-nila" --format "{{.ID}}"') do set "olddb=%%i"
if not defined src goto missing
if not defined dst goto missing
if "%src%"=="%dst%" goto missing
if not exist "%~dp0transfer\nila.py" goto missing
docker cp "%~dp0transfer\nila.py" "%dst%:%tool%"
if errorlevel 1 goto failed
echo Copying only the Nila customer and company. Keep both apps idle.
docker exec -i %src% python - export < "%~dp0transfer\nila.py" | docker exec -i %dst% python %tool% load
set "rc=%errorlevel%"
docker exec %dst% rm -f %tool%
if not "%rc%"=="0" goto failed
echo Stopping the old demo only. Its volumes are retained.
if defined oldweb docker stop %oldweb%
docker stop %src%
if defined olddb docker stop %olddb%
exit /b 0
:missing
echo Start both original Docker projects first. Check ports 8000 and 8011. Extract the entire ZIP before running.
goto failed
:failed
echo Transfer did not complete. Keep both databases and check the message above.
exit /b 1
