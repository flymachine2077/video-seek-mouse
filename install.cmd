@echo off
setlocal
cd /d "%~dp0"

rem 双击这个文件 = 临时起一个本地静态服务 + 打开 Tampermonkey 安装页
rem 服务只监听 127.0.0.1，30 分钟后自动退出，关掉黑窗口也能提前结束

set TTL=1800
start "video-seek serve" /min node serve.js
timeout /t 2 >nul
start "" "http://127.0.0.1:8731/video-seek.user.js"
