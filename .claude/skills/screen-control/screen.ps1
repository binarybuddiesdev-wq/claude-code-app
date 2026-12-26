# Screenshots, clicks and keys on one window, through Windows itself (screen-control skill).
param(
  [Parameter(Mandatory)][string]$process,   # process name, e.g. claude, chrome, msedge
  [string]$title = "",                      # regex the window title must match
  [ValidateSet("shot","click","move","keys","wheel")][string]$do = "shot",
  [int]$x = 0, [int]$y = 0,                 # screenshot pixels; for wheel, y is the turn
  [string]$keys = "",                       # SendKeys text, e.g. "^k" or "{ESC}"
  [Parameter(Mandatory)][string]$out
)
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type @"
using System; using System.Runtime.InteropServices;
public class Screen2 {
 [StructLayout(LayoutKind.Sequential)] public struct R { public int L,T,Rr,B; }
 [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr c);
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);
 [DllImport("user32.dll")] public static extern void mouse_event(uint f,uint x,uint y,int d,IntPtr e);
}
"@
# Per monitor, or a window on a second screen with another scale is captured cut off.
[Screen2]::SetProcessDpiAwarenessContext([IntPtr](-4)) | Out-Null
$p = Get-Process $process -ErrorAction SilentlyContinue |
  Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -match $title } |
  Select-Object -First 1
if (-not $p) { "no window"; exit 1 }
$h = $p.MainWindowHandle
[Screen2]::ShowWindow($h, 3) | Out-Null
(New-Object -ComObject WScript.Shell).AppActivate($p.Id) | Out-Null
[Screen2]::SetForegroundWindow($h) | Out-Null
Start-Sleep -Milliseconds 700
# Someone is using the PC: send nothing.
if ([Screen2]::GetForegroundWindow() -ne $h) { "not in front"; exit 2 }
$r = New-Object Screen2+R; [Screen2]::GetWindowRect($h, [ref]$r) | Out-Null
if ($do -in "click","move") { [Screen2]::SetCursorPos($r.L + $x, $r.T + $y) | Out-Null }
if ($do -eq "click") { [Screen2]::mouse_event(2,0,0,0,0); [Screen2]::mouse_event(4,0,0,0,0) }
if ($do -eq "keys") { [System.Windows.Forms.SendKeys]::SendWait($keys) }
if ($do -eq "wheel") {
  [Screen2]::SetCursorPos(($r.L + $r.Rr) / 2, ($r.T + $r.B) / 2) | Out-Null
  [Screen2]::mouse_event(0x800,0,0,$y,[IntPtr]::Zero)
}
Start-Sleep -Milliseconds 1000
$b = New-Object Drawing.Bitmap ($r.Rr - $r.L), ($r.B - $r.T)
[Drawing.Graphics]::FromImage($b).CopyFromScreen($r.L, $r.T, 0, 0, $b.Size)
$b.Save($out)
"rect $($r.L),$($r.T) $($b.Width)x$($b.Height)"
