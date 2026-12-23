param(
  [string]$Title = 'bilibili',
  [int]$Button = 2,
  [int]$HoldMs = 80,
  [int]$X = -1,
  [int]$Y = -1,
  [switch]$Exact
)

$ErrorActionPreference = 'Continue'
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class SideBtn3 {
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
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct MI { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct INP { public uint type; public MI mi; }
  [DllImport("user32.dll", SetLastError=true)] public static extern uint SendInput(uint n, INP[] i, int sz);

  public static IntPtr FindByTitle(string sub) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h,l)=> { if(IsWindowVisible(h)){ var sb=new StringBuilder(256); GetWindowText(h,sb,256); if(sb.ToString().IndexOf(sub, StringComparison.OrdinalIgnoreCase) >= 0){ found=h; return false; } } return true; }, IntPtr.Zero);
    return found;
  }
  public static IntPtr FindByExact(string title) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h,l)=> { if(IsWindowVisible(h)){ var sb=new StringBuilder(256); GetWindowText(h,sb,256); if(sb.ToString() == title){ found=h; return false; } } return true; }, IntPtr.Zero);
    return found;
  }
  public static string TitleOf(IntPtr h) { var sb=new StringBuilder(256); GetWindowText(h,sb,256); return sb.ToString(); }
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

$h = if ($Exact) { [SideBtn3]::FindByExact($Title) } else { [SideBtn3]::FindByTitle($Title) }
if ($h -eq [IntPtr]::Zero) { "window not found: $Title"; exit 1 }
"window=$h title='$([SideBtn3]::TitleOf($h))'"
$ok = [SideBtn3]::ForceForeground($h)
"forceFg=$ok fg=$([SideBtn3]::GetForegroundWindow())"
$r = New-Object SideBtn3+RECT
[void][SideBtn3]::GetWindowRect($h, [ref]$r)
if ($X -lt 0) { $X = $r.Left + [int](($r.Right - $r.Left) * 0.5) }
if ($Y -lt 0) { $Y = $r.Top + [int](($r.Bottom - $r.Top) * 0.35) }
[void][SideBtn3]::SetCursorPos($X, $Y)
Start-Sleep -Milliseconds 200
[void][SideBtn3]::ForceForeground($h)
$d = [SideBtn3]::Down($Button)
Start-Sleep -Milliseconds $HoldMs
$u = [SideBtn3]::Up($Button)
"sent button=$Button at $X,$Y down=$d up=$u"
