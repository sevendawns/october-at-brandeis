@echo off
setlocal
pushd "%~dp0"
node tools\serve.mjs --open
if errorlevel 1 pause
popd
endlocal
