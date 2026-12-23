#Requires AutoHotkey v2.0
#SingleInstance Force

; =====================================================================
;  鼠标侧键 -> 浏览器视频控制（配合独立扩展 video-seek-mouse\extension）
;
;  机制：把侧键换成 F15 / F16 两个虚拟键，只转发"按下 / 松开"两个时刻，
;        由页面脚本判断短按（跳 5 秒）还是长按（倍速 / 倒带）。
;
;  为什么是 F15/F16 而不是 F13/F14：
;    F13/F14 会被页面里残留的油猴脚本（2.1.0）一起响应，
;    造成一次按键弹两套提示、执行两次动作。换成 F15/F16 后旧脚本收不到，
;    等于被旁路，不需要去 Tampermonkey 面板禁用任何东西。
;
;  范围：只在这几个浏览器窗口处于前台时接管侧键，其他程序完全不受影响
;  用法：双击运行；开机自启已在 Startup 里放了 VideoSeekMouseHotkey.lnk
; =====================================================================

ENABLE_LOG := true
LOGFILE := A_Temp "\video-seek-sidebtn.log"

GroupAdd('Browsers', 'ahk_exe chrome.exe')
GroupAdd('Browsers', 'ahk_exe msedge.exe')
GroupAdd('Browsers', 'ahk_exe firefox.exe')
GroupAdd('Browsers', 'ahk_exe brave.exe')
GroupAdd('Browsers', 'ahk_exe vivaldi.exe')
GroupAdd('Browsers', 'ahk_exe opera.exe')
GroupAdd('Browsers', 'ahk_exe QQBrowser.exe')
GroupAdd('Browsers', 'ahk_exe 360se.exe')
GroupAdd('Browsers', 'ahk_exe 360chrome.exe')

WriteLog(msg) {
    global ENABLE_LOG, LOGFILE
    if !ENABLE_LOG
        return
    try FileAppend(A_Now "  " msg "`n", LOGFILE)
}

#HotIf WinActive('ahk_group Browsers')

XButton1::
{
    WriteLog("XButton1 down -> F15")
    Send('{F15 down}')
    KeyWait('XButton1')
    Send('{F15 up}')
    WriteLog("XButton1 up")
}

XButton2::
{
    WriteLog("XButton2 down -> F16")
    Send('{F16 down}')
    KeyWait('XButton2')
    Send('{F16 up}')
    WriteLog("XButton2 up")
}

#HotIf

; ---------------------------------------------------------------------
; 想对调快进与倒带对应的侧键，就把 F15 / F16 两处对调。
; 想全局生效（不在浏览器里也转发）就删掉 #HotIf 那两行。
; 若 F15/F16 被别的软件占用，换成 F17/F18 等，并同步改扩展里的 VK 常量。
; 日志在 %TEMP%\video-seek-sidebtn.log，ENABLE_LOG := false 可关。
; ---------------------------------------------------------------------
