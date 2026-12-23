param(
  [string]$Mode = 'none',
  [string]$Page = '/t',
  [int]$Button = 1,
  [int]$HoldMs = 80,
  [int]$WaitMs = 1600,
  [int]$StartAt = -1,
  [switch]$NoClose,
  [switch]$FlagDisableClick,
  [switch]$SkipSend
)

$ErrorActionPreference = 'Continue'
$dir = $PSScriptRoot
$url = "http://127.0.0.1:8765${Page}?mode=${Mode}"
if ($StartAt -ge 0) { $url += "&start=$StartAt" }

# --- 确保测试服务器在跑 ---
try {
  Invoke-WebRequest -Uri 'http://127.0.0.1:8765/log' -TimeoutSec 2 -UseBasicParsing | Out-Null
} catch {
  $srv = Start-Process -FilePath 'node' -ArgumentList (Join-Path $dir 'server.js') -WorkingDirectory $dir -WindowStyle Hidden -PassThru
  Start-Sleep -Milliseconds 800
  "server started pid=$($srv.Id)"
}
Invoke-WebRequest -Uri 'http://127.0.0.1:8765/reset' -UseBasicParsing | Out-Null

Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class SideBtn2 {
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public MOUSEINPUT mi; }
  [DllImport("user32.dll", SetLastError=true)] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr h, bool altTab);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);

  public static IntPtr FindByTitle(string sub) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      var sb = new StringBuilder(256);
      GetWindowText(h, sb, 256);
      if (sb.ToString().Contains(sub)) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }

  public static string TitleOf(IntPtr h) {
    var sb = new StringBuilder(256);
    GetWindowText(h, sb, 256);
    return sb.ToString();
  }

  static uint SendOne(uint flags, uint mouseData) {
    INPUT i = new INPUT();
    i.type = 0; i.mi.dwFlags = flags; i.mi.mouseData = mouseData;
    return SendInput(1, new INPUT[] { i }, Marshal.SizeOf(typeof(INPUT)));
  }

  public static uint ClickAt(int x, int y) {
    SetCursorPos(x, y);
    System.Threading.Thread.Sleep(60);
    uint a = SendOne(0x0002, 0);
    System.Threading.Thread.Sleep(40);
    a += SendOne(0x0004, 0);
    return a;
  }

  public static uint SendSide(int xbutton, int holdMs) {
    uint a = SendOne(0x0080, (uint)xbutton);
    System.Threading.Thread.Sleep(holdMs);
    a += SendOne(0x0100, (uint)xbutton);
    return a;
  }
}
"@

$prof = Join-Path $env:TEMP ("edge-sidebtn-prof-" + $Mode + "-" + [guid]::NewGuid().ToString("N").Substring(0, 6))
$args = @("--user-data-dir=$prof", '--no-first-run', '--no-default-browser-check', '--disable-sync', '--disable-extensions', '--window-size=1024,900', '--window-position=100,80', '--app=' + $url)
$p = Start-Process -FilePath 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe' -ArgumentList $args -PassThru

# 1) 等窗口出现
$h = [IntPtr]::Zero
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Milliseconds 400
  $h = [SideBtn2]::FindByTitle('sidebtn-test')
  if ($h -ne [IntPtr]::Zero) { break }
}
if ($h -eq [IntPtr]::Zero) {
  "FAILED to find window"
  exit 1
}

# 2) 等页面脚本完成初始化（alive 事件 1.2s 后发出）
$alive = $false
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 250
  try {
    $logNow = Invoke-RestMethod -Uri 'http://127.0.0.1:8765/log'
    if ($logNow | Where-Object { $_.kind -eq 'alive' }) { $alive = $true; break }
  } catch {}
}
"alive-after-init: $alive"

# 3) 置顶（避免被其它窗口挡住）、点中心激活、发侧键
$ws = New-Object -ComObject WScript.Shell
[void]$ws.AppActivate('sidebtn-test')
[void][SideBtn2]::ShowWindow($h, 9)
[void][SideBtn2]::SetWindowPos($h, [IntPtr](-1), 0, 0, 0, 0, 0x0001 -bor 0x0002 -bor 0x0040)
[void][SideBtn2]::BringWindowToTop($h)
[void][SideBtn2]::SetForegroundWindow($h)
[SideBtn2]::SwitchToThisWindow($h, $true)
Start-Sleep -Milliseconds 500
$r = New-Object SideBtn2+RECT
[void][SideBtn2]::GetWindowRect($h, [ref]$r)
$cx = $r.Left + [int](($r.Right - $r.Left) * 0.5)
$cy = $r.Top + [int](($r.Bottom - $r.Top) * 0.7)
$pt = New-Object SideBtn2+POINT
$pt.X = $cx; $pt.Y = $cy
$under = [SideBtn2]::WindowFromPoint($pt)
$root = [SideBtn2]::GetAncestor($under, 2)
"window=$h rect=$($r.Left),$($r.Top),$($r.Right),$($r.Bottom) click=$cx,$cy under=$under root=$root underRootIsWindow=$($root -eq $h) fg=$([SideBtn2]::GetForegroundWindow())"

if ($root -eq $h -and -not $SkipSend) {
  if (-not $FlagDisableClick) {
    $clickSent = [SideBtn2]::ClickAt($cx, $cy)
    "click SendInput count=$($clickSent)/2"
    Start-Sleep -Milliseconds 300
  }
  $sideSent = [SideBtn2]::SendSide($Button, $HoldMs)
  "side SendInput count=$($sideSent)/2"
} elseif ($SkipSend) {
  "SKIP send: window left open for manual/MCP focus"
} else {
  "SKIP input: cursor is not over the test window (covered by another window)"
}

$log = Invoke-RestMethod -Uri 'http://127.0.0.1:8765/log'
"=== events ($Mode, XButton$Button) ==="
$log | ForEach-Object { $_ | ConvertTo-Json -Compress }

if (-not $NoClose) {
  [void][SideBtn2]::PostMessage($h, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero)
  Start-Sleep -Milliseconds 600
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like "*$prof*" } | ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  }
}
