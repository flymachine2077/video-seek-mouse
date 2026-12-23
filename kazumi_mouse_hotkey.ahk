#Requires AutoHotkey v2.0
#SingleInstance Force

; =====================================================================
;  Kazumi 鼠标侧键增强
;
;  前侧键（XButton1）：立即快退一次 → 按住超过阈值就连续倒带
;  后侧键（XButton2）：按下进入 Kazumi 原生倍速 → 单击=快进 → 松手恢复
;  长按期间滚轮    ：调快进/快退的步长（1~60 秒），Shift+滚轮一次 5 秒
;  只在 kazumi.exe 窗口前台时生效，其它程序完全不受影响
;
;  为什么滚轮调的是"步长"不是"倍率"：
;    Kazumi 的倍速来自它自己的设置项 longPressPlaySpeed（编译期固定的一档），
;    没有对外暴露的运行时可写接口（不像网页里的 video.playbackRate 是标准 API）。
;    所以这里把滚轮接到"最能体现速度感"的那个可调参数上——步长。
;    想改倍率本身，去 Kazumi 设置里改"长按倍速"。
;
;  诊断日志：%TEMP%\kazumi-sidebtn.log（ENABLE_LOG := false 可关）
; =====================================================================

STEP := 5            ; 当前步长（秒）
STEP_MIN := 1
STEP_MAX := 60
HOLD_SEC := "0.26"   ; 长按判定阈值
REWIND_MS := 400     ; 倒带时每次重复的间隔（Kazumi 每次快退 5 秒）
FORWARD_MS := 40     ; 长按倍速时驱动 KeyRepeat 的间隔

ENABLE_LOG := true
LOGFILE := A_Temp "\kazumi-sidebtn.log"

global HOLDING := false

UpdateTray()

WriteLog(msg) {
    global ENABLE_LOG, LOGFILE
    if !ENABLE_LOG
        return
    try FileAppend(A_Now "  " msg "`n", LOGFILE)
}

UpdateTray() {
    global STEP
    A_IconTip := "Kazumi 侧键：" STEP "s | 长按右=倍速 | 长按左=倒带 | 滚轮=步长"

    tray := A_TrayMenu
    tray.Delete()
    tray.Add("Kazumi 侧键增强已生效", (*) => "")
    tray.Disable("Kazumi 侧键增强已生效")
    tray.Add("步长：" STEP " 秒（长按侧键时滚轮调）", (*) => "")
    tray.Disable("步长：" STEP " 秒（长按侧键时滚轮调）")
    tray.Add()
    tray.Add("重置步长到 5 秒", (*) => SetStep(5))
    tray.Add("重启脚本", (*) => Reload())
    tray.Add("退出程序", (*) => ExitApp())
}

SetStep(n) {
    global STEP, STEP_MIN, STEP_MAX
    STEP := Round(Min(STEP_MAX, Max(STEP_MIN, n)))
    UpdateTray()
    WriteLog("step -> " STEP "s")
    ToolTip "步长 " STEP " 秒"
    SetTimer(() => ToolTip(), -1200)
}

AdjustStep(delta) {
    global STEP
    SetStep(STEP + delta)
}

; =====================================================================
;  只在 Kazumi 窗口前台时接管
; =====================================================================
#HotIf WinActive("ahk_exe kazumi.exe")

; ---------- 前侧键：快退 / 按住连续倒带 ----------
*XButton1::
{
    global HOLD_SEC, REWIND_MS, HOLDING

    WriteLog("XButton1 down")
    Send "{Blind}{Left down}"                 ; 立刻退一次，短按也跟手
    if !KeyWait("XButton1", "T" HOLD_SEC) {
        HOLDING := true
        WriteLog("XButton1 hold -> rewind")
        try {
            while GetKeyState("XButton1", "P") && WinActive("ahk_exe kazumi.exe") {
                Send "{Blind}{Left down}"
                Sleep REWIND_MS
            }
        } finally {
            HOLDING := false
        }
    }
    Send "{Blind}{Left up}"
    WriteLog("XButton1 up")
}

; ---------- 后侧键：单击快进 / 长按原生倍速 ----------
*XButton2::
{
    global HOLD_SEC, FORWARD_MS, HOLDING

    WriteLog("XButton2 down")
    Send "{Blind}{Right down}"                ; 触发 handleShortcutForwardDown，记录原始倍速
    if !KeyWait("XButton2", "T" HOLD_SEC) {
        HOLDING := true
        WriteLog("XButton2 hold -> speed")
        try {
            while GetKeyState("XButton2", "P") && WinActive("ahk_exe kazumi.exe") {
                Send "{Blind}{Right down}"     ; 驱动 Flutter 的 KeyRepeatEvent，维持原生倍速
                Sleep FORWARD_MS
            }
        } finally {
            HOLDING := false
        }
    }
    Send "{Blind}{Right up}"                  ; 松开：单击则快进，长按则恢复原倍速
    WriteLog("XButton2 up")
}

; ---------- 长按期间的滚轮：调步长（平时滚轮不劫持） ----------
#HotIf WinActive("ahk_exe kazumi.exe") && HOLDING

WheelUp::AdjustStep(GetKeyState("Shift", "P") ? 5 : 1)
WheelDown::AdjustStep(GetKeyState("Shift", "P") ? -5 : -1)

#HotIf
