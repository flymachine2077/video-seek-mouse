param(
  [Parameter(Mandatory = $true)][string]$Url,
  [string]$Title = 'Microsoft​ Edge'
)
$ErrorActionPreference = 'Continue'
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class NavEdge3 {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool c);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static IntPtr Find(string sub) {
    IntPtr f = IntPtr.Zero;
    EnumWindows((h, l) => {
      if (IsWindowVisible(h)) {
        var sb = new StringBuilder(256);
        GetWindowText(h, sb, 256);
        if (sb.ToString().Contains(sub)) { f = h; return false; }
      }
      return true;
    }, IntPtr.Zero);
    return f;
  }
  public static bool Force(IntPtr h) {
    IntPtr fg = GetForegroundWindow();
    uint ft = GetWindowThreadProcessId(fg, IntPtr.Zero);
    uint ct = GetCurrentThreadId();
    AttachThreadInput(ct, ft, true);
    ShowWindow(h, 9);
    SetWindowPos(h, new IntPtr(-1), 40, 40, 1500, 1000, 0x0040);
    keybd_event(0x12, 0, 0, UIntPtr.Zero);
    keybd_event(0x12, 0, 2, UIntPtr.Zero);
    SetForegroundWindow(h);
    BringWindowToTop(h);
    AttachThreadInput(ct, ft, false);
    return GetForegroundWindow() == h;
  }
  public static void Combo(byte mod, byte key) {
    keybd_event(mod, 0, 0, UIntPtr.Zero);
    keybd_event(key, 0, 0, UIntPtr.Zero);
    keybd_event(key, 0, 2, UIntPtr.Zero);
    keybd_event(mod, 0, 2, UIntPtr.Zero);
  }
  public static void Key(byte k) {
    keybd_event(k, 0, 0, UIntPtr.Zero);
    keybd_event(k, 0, 2, UIntPtr.Zero);
  }
}
"@
$h = [NavEdge3]::Find($Title)
if ($h -eq [IntPtr]::Zero) { "window not found: $Title"; exit 1 }
"h=$h force=$([NavEdge3]::Force($h))"
Start-Sleep -Milliseconds 300
[NavEdge3]::Combo(0x11, 0x4C)
Start-Sleep -Milliseconds 200
Set-Clipboard -Value $Url
[NavEdge3]::Combo(0x11, 0x56)
Start-Sleep -Milliseconds 250
[NavEdge3]::Key(0x0D)
Start-Sleep -Seconds 2
"navigated: $Url"
