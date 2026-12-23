@echo off
setlocal

rem ====================================================================
rem  关闭 Edge 并重新启动，让未打包扩展重新从磁盘加载
rem  扩展代码（content.js）更新后必须走这一步，否则页面里跑的还是旧代码
rem  会带 --restore-last-session，标签页自动恢复
rem ====================================================================

echo 正在关闭 Edge ...
taskkill /IM msedge.exe >nul 2>&1
timeout /t 3 >nul

echo 重新启动 Edge（恢复上次会话）...
start "" msedge --restore-last-session
timeout /t 6 >nul

echo.
echo 完成。打开一个视频页按 Ctrl+F5 强刷，然后长按前进侧键测试。
echo.
pause
