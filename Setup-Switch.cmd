@echo off
setlocal EnableExtensions
set "web="
set "tempdir=/tmp/vw-update-%RANDOM%-%RANDOM%"
for /f "tokens=1" %%i in ('docker ps --filter "label=com.docker.compose.service=web" --format "{{.ID}} {{.Ports}}" ^| findstr /L /C:":5173->5173/tcp"') do set "web=%%i"
if not defined web goto failed
docker inspect --format "{{range .Mounts}}{{println .Type .Destination}}{{end}}" %web% | findstr /X /C:"bind /app" >nul
if errorlevel 1 goto failed
docker exec %web% mkdir "%tempdir%"
if errorlevel 1 goto failed
docker cp "%~dp0frontend\src" "%web%:%tempdir%/src"
if errorlevel 1 goto failed
docker cp "%~dp0transfer\before" "%web%:%tempdir%/before"
if errorlevel 1 goto failed
docker cp "%~dp0transfer\prior" "%web%:%tempdir%/prior"
if errorlevel 1 goto failed
docker exec -i %web% node - "%tempdir%" < "%~dp0transfer\apply.cjs"
if errorlevel 1 goto failed
docker exec %web% rm -rf "%tempdir%"
set "api="
for /f "tokens=1" %%i in ('docker ps --filter "label=com.docker.compose.service=api" --format "{{.ID}} {{.Ports}}" ^| findstr /L /C:":8000->8000/tcp"') do set "api=%%i"
if not defined api goto failed
docker ps --filter "label=com.docker.compose.project=variworks-nila" --filter "label=com.docker.compose.service=api" --format "{{.Ports}}" | findstr /L /C:":8011->8000/tcp" >nul
if not errorlevel 1 (
  call "%~dp0Add-Nila.cmd"
  if errorlevel 1 goto failed
)
docker exec -i %api% python - < "%~dp0transfer\grant.py"
if errorlevel 1 goto failed
echo Ready. Sign in with s73394911@gmail.com, open Profile and select Nila Design Studio.
start "" "http://localhost:5173/signin"
pause
exit /b 0
:failed
echo Check the message above. The original 5173 web and 8000 API must be running. See SWITCH.md.
pause
exit /b 1
