@echo off
setlocal

cd /d "%~dp0"

if exist "run-local.env.cmd" call "run-local.env.cmd"

if not defined POSTGRES_USER set POSTGRES_USER=admin
if not defined POSTGRES_PASSWORD set POSTGRES_PASSWORD=password
if not defined POSTGRES_DB set POSTGRES_DB=diplomadb
if not defined POSTGRES_HOST set POSTGRES_HOST=localhost
if not defined POSTGRES_PORT set POSTGRES_PORT=5432
if not defined VITE_API_URL set VITE_API_URL=http://localhost:6001

if /I not "%~1"=="--skip-init" (
  echo Initializing database...
  pushd server
  node initDb.js
  if errorlevel 1 (
    echo Database initialization failed.
    popd
    exit /b 1
  )
  popd
)

echo Starting project...
start "" "http://localhost:5173"
npm.cmd run dev
