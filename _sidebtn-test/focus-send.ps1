param(
  [int]$Button = 1,
  [int]$HoldMs = 80,
  [int]$WaitMs = 1600,
  [switch]$NoClose
)

$ErrorActionPreference = 'Continue'
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class FocusWin {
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
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct MI { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct INP { public uint type; public MI mi; }
  [DllImport("user32.dll", SetLastError=true)] public static extern uint SendInput(uint n, INP[] i, int sz);

  public static IntPtr FindByTitle(string sub) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h,l)=> { if(!IsWindowVisible(h)) return true; var sb=new StringBuilder(256); GetWindowText(h,sb,256); if(sb.ToString().Contains(sub)){ found=h; return false;} return true; }, IntPtr.Zero);
    return found;
  }
  public static bool ForceForeground(IntPtr h) {
    IntPtr fg = GetForegroundWindow();
    uint fgThread = GetWindowThreadProcessId(fg, IntPtr.Zero);
    uint curThread = GetCurrentThreadId();
    AttachThreadInput(curThread, fgThread, true);
    ShowWindow(h, 9);
    keybd_event(0x12, 0, 0, UIntPtr.Zero);
    keybd_event(0x12, 0, 2, UIntPtr.Zero);
    SetForegroundWindow(h);
    BringWindowToTop(h);
    AttachThreadInput(curThread, fgThread, false);
    return GetForegroundWindow() == h;
  }
  public static uint Down(int b){ INP i=new INP(); i.type=0; i.mi.dwFlags=0x0080; i.mi.mouseData=(uint)b; return SendInput(1,new INP[]{i},Marshal.SizeOf(typeof(INP))); }
  public static uint Up(int b){ INP i=new INP(); i.type=0; i.mi.dwFlags=0x0100; i.mi.mouseData=(uint)b; return SendInput(1,new INP[]{i},Marshal.SizeOf(typeof(INP))); }
}
"@

$h = [FocusWin]::FindByTitle('sidebtn-test')
"h=$h"
if ($h -eq [IntPtr]::Zero) { exit 1 }
$ok = [FocusWin]::ForceForeground($h)
"forceFg=$ok fg=$([FocusWin]::GetForegroundWindow()) h=$h"
$r = New-Object FocusWin+RECT
[void][FocusWin]::GetWindowRect($h, [ref]$r)
$cx = $r.Left + [int](($r.Right - $r.Left) * 0.5)
$cy = $r.Top + [int](($r.Bottom - $r.Top) * 0.7)
[void][FocusWin]::SetCursorPos($cx, $cy)
Start-Sleep -Milliseconds 400
$ok2 = [FocusWin]::ForceForeground($h)
"afterMove forceFg=$ok2 fg=$([FocusWin]::GetForegroundWindow())"
$d = [FocusWin]::Down($Button)
Start-Sleep -Milliseconds $HoldMs
$u = [FocusWin]::Up($Button)
"sent down=$d up=$u"
Start-Sleep -Milliseconds $WaitMs
Invoke-RestMethod -Uri 'http://127.0.0.1:8765/log' | ForEach-Object { $_ | ConvertTo-Json -Compress }

if (-not $NoClose) {
  [void][FocusWin]::PostMessage($h, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
  Start-Sleep -Milliseconds 600
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*edge-sidebtn-prof-*' } | ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  }
}
