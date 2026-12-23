param(
  [string]$Title = 'sidebtn-X',
  [int]$HoldMs = 420,
  [int]$ClickHoldMs = 40,
  [int]$AfterClickMs = 100,
  [int]$X = -1,
  [int]$Y = -1,
  [int]$SettleMs = 500
)

$ErrorActionPreference = 'Continue'
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class SideBtnLock {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool c);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct MI { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct INP { public uint type; public MI mi; }
  [DllImport("user32.dll", SetLastError=true)] public static extern uint SendInput(uint n, INP[] i, int sz);

  public static IntPtr FindExact(string title) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h,l)=> { if(IsWindowVisible(h)){ var sb=new StringBuilder(256); GetWindowText(h,sb,256); if(sb.ToString() == title){ found=h; return false; } } return true; }, IntPtr.Zero);
    return found;
  }
  public static bool Force(IntPtr h) {
    IntPtr fg = GetForegroundWindow();
    uint ft = GetWindowThreadProcessId(fg, IntPtr.Zero);
    uint ct = GetCurrentThreadId();
    AttachThreadInput(ct, ft, true);
    ShowWindow(h, 9);
    keybd_event(0x12, 0, 0, UIntPtr.Zero);
    keybd_event(0x12, 0, 2, UIntPtr.Zero);
    SetForegroundWindow(h);
    BringWindowToTop(h);
    AttachThreadInput(ct, ft, false);
    return GetForegroundWindow() == h;
  }
  public static uint Send(uint flags, uint data) {
    INP i = new INP(); i.type = 0; i.mi.dwFlags = flags; i.mi.mouseData = data;
    return SendInput(1, new INP[] { i }, Marshal.SizeOf(typeof(INP)));
  }
}
"@

$h = [SideBtnLock]::FindExact($Title)
if ($h -eq [IntPtr]::Zero) { "window not found: $Title"; exit 1 }
"window=$h"
[void][SideBtnLock]::Force($h)
$r = New-Object SideBtnLock+RECT
[void][SideBtnLock]::GetWindowRect($h, [ref]$r)
if ($X -lt 0) { $X = $r.Left + [int](($r.Right - $r.Left) * 0.5) }
if ($Y -lt 0) { $Y = $r.Top + [int](($r.Bottom - $r.Top) * 0.35) }
[void][SideBtnLock]::SetCursorPos($X, $Y)
Start-Sleep -Milliseconds 200
[void][SideBtnLock]::Force($h)

# 1) 前进侧键按下并保持，等待进入长按倍速
$a = [SideBtnLock]::Send(0x0080, 2)
Start-Sleep -Milliseconds $HoldMs
# 2) 左键按下再松开（锁定/解锁）
$b = [SideBtnLock]::Send(0x0002, 0)
Start-Sleep -Milliseconds $ClickHoldMs
$c = [SideBtnLock]::Send(0x0004, 0)
Start-Sleep -Milliseconds $AfterClickMs
# 3) 松开前进侧键
$d = [SideBtnLock]::Send(0x0100, 2)
"sent xdown=$a leftdown=$b leftup=$c xup=$d at $X,$Y"
Start-Sleep -Milliseconds $SettleMs
