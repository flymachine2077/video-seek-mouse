#Requires AutoHotkey v2.0
#SingleInstance Force

; =====================================================================
;  应急版：侧键直接发 ← / →，不依赖任何页面脚本（油猴 / 扩展都可以没有）
;
;  用法：先右键托盘图标退出正在跑的 mouse-side-buttons.ahk，
;        再双击本文件。否则两个脚本会同时抢侧键。
;
;  能做什么：B 站 / YouTube / 多数网页播放器，←/→ 就是快退/快进 5 秒
;  做不到  ：长按倍速、滚轮调速、无视频时不干扰（这里会在页面上滚动）
; =====================================================================

GroupAdd('Browsers', 'ahk_exe chrome.exe')
GroupAdd('Browsers', 'ahk_exe msedge.exe')
GroupAdd('Browsers', 'ahk_exe firefox.exe')
GroupAdd('Browsers', 'ahk_exe brave.exe')
GroupAdd('Browsers', 'ahk_exe vivaldi.exe')
GroupAdd('Browsers', 'ahk_exe opera.exe')
GroupAdd('Browsers', 'ahk_exe QQBrowser.exe')
GroupAdd('Browsers', 'ahk_exe 360se.exe')
GroupAdd('Browsers', 'ahk_exe 360chrome.exe')

#HotIf WinActive('ahk_group Browsers')

XButton1::Send('{Left}')
XButton2::Send('{Right}')

#HotIf

; 想调步长就去播放器自己的设置里调（YouTube / B 站默认 5 秒）
