# InkNote setup. Normally started by "InkNote Setup.exe", which carries the whole app inside itself and passes its own
# path as -Package (and -Uninstall from "Uninstall InkNote.exe" / Apps & features). It can also run from an unpacked
# folder ("Install InkNote.bat").
# It unpacks InkNote as a standalone app (its own InkNote.exe) into your user profile and creates
# Start menu and Desktop shortcuts. No admin rights needed. On a PC whose processor type has no app
# package in this folder, it falls back to running InkNote in a Microsoft Edge app window.
# The window is drawn with WPF so it matches the app; the real work runs in the background so the
# window never freezes, and no console window is left behind.
param([switch]$Uninstall, [string]$Package, [switch]$Update)

$ErrorActionPreference = 'Stop'

# ---------------------------------------------------------------- no console window
try {
    Add-Type -Name Con -Namespace InkSetup -MemberDefinition '[DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow(); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);'
    $cw = [InkSetup.Con]::GetConsoleWindow(); if ($cw -ne [IntPtr]::Zero) { [void][InkSetup.Con]::ShowWindow($cw, 0) }
} catch { }

Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase, System.Windows.Forms

$AppName  = 'InkNote'
$Source   = Split-Path -Parent $PSScriptRoot
$Dest     = Join-Path $env:LOCALAPPDATA 'Programs\InkNote'
$Profile2 = Join-Path $env:LOCALAPPDATA 'InkNote\Profile'
$StartLnk = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\InkNote.lnk'
$DeskLnk  = Join-Path ([Environment]::GetFolderPath('Desktop')) 'InkNote.lnk'
$Items    = @('index.html', 'css', 'js', 'addons', 'vendor', 'mcp', 'electron', 'package.json', 'README.md')
$Arch     = try { $na = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Environment').PROCESSOR_ARCHITECTURE; if ($na -match 'ARM64') { 'arm64' } else { 'x64' } } catch { if ("$env:PROCESSOR_ARCHITEW6432$env:PROCESSOR_ARCHITECTURE" -match 'ARM64') { 'arm64' } else { 'x64' } }
$Zip      = Join-Path $PSScriptRoot "runtime-$Arch.zip"
$Native   = Test-Path $Zip
$Exe      = Join-Path $Dest 'InkNote.exe'
$AppDir   = if ($Native) { Join-Path $Dest 'resources\app' } else { $Dest }
$Log      = Join-Path $env:TEMP 'InkNote-setup.log'
$Version  = try { (Get-Content (Join-Path $Source 'package.json') -Raw | ConvertFrom-Json).version } catch { '' }
$UninstKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\InkNote'
$Pkg = $null
if ($Package) {
    # the app travels inside InkNote Setup.exe: find it there (see the trailer described in the setup program)
    Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
    if (-not ('InkSetup.Part' -as [type])) {
        Add-Type -TypeDefinition @"
using System; using System.IO;
namespace InkSetup {
  public class Part : Stream {
    Stream s; long off, len, pos;
    public Part(Stream s, long off, long len) { this.s = s; this.off = off; this.len = len; }
    public override bool CanRead { get { return true; } }
    public override bool CanSeek { get { return true; } }
    public override bool CanWrite { get { return false; } }
    public override long Length { get { return len; } }
    public override long Position { get { return pos; } set { pos = value; } }
    public override int Read(byte[] b, int o, int c) { if (pos >= len) return 0; if (c > len - pos) c = (int)(len - pos); s.Position = off + pos; int n = s.Read(b, o, c); pos += n; return n; }
    public override long Seek(long o, SeekOrigin w) { pos = w == SeekOrigin.Begin ? o : w == SeekOrigin.Current ? pos + o : len + o; return pos; }
    public override void Flush() { }
    public override void SetLength(long v) { throw new NotSupportedException(); }
    public override void Write(byte[] b, int o, int c) { throw new NotSupportedException(); }
  }
}
"@
    }
    $fs = [System.IO.File]::Open($Package, 'Open', 'Read', 'ReadWrite')
    try {
        $tb = New-Object byte[] 48; [void]$fs.Seek(-48, 'End'); [void]$fs.Read($tb, 0, 48)
        if ([System.Text.Encoding]::ASCII.GetString($tb, 0, 8) -ne 'INKSETUP') { throw 'not a setup file' }
        $Pkg = @{ Path = $Package; Ps1Off = [BitConverter]::ToInt64($tb, 8); Ps1Len = [BitConverter]::ToInt64($tb, 16); PngOff = [BitConverter]::ToInt64($tb, 24); PngLen = [BitConverter]::ToInt64($tb, 32); ZipOff = [BitConverter]::ToInt64($tb, 40) }
        $end = $fs.Length - 48; $vb = New-Object byte[] 32
        if ($end -ge 32) { [void]$fs.Seek($end - 32, 'Begin'); [void]$fs.Read($vb, 0, 32); if ([System.Text.Encoding]::ASCII.GetString($vb, 0, 6) -eq 'INKVER') { $end -= 32 } }   # the version block, read by the setup program
        $Pkg.ZipLen = $end - $Pkg.ZipOff
        if ($Pkg.ZipOff -gt 0 -and $Pkg.ZipLen -gt 0) {
            $za = New-Object System.IO.Compression.ZipArchive((New-Object InkSetup.Part($fs, $Pkg.ZipOff, $Pkg.ZipLen)), 'Read')
            $pj = $za.GetEntry('app/package.json'); if ($pj) { $r = New-Object System.IO.StreamReader($pj.Open()); try { $Version = ($r.ReadToEnd() | ConvertFrom-Json).version } finally { $r.Dispose() } }
            $Native = [bool]($za.Entries | Where-Object { $_.FullName.StartsWith("runtime-$Arch/") } | Select-Object -First 1)
            $AppDir = if ($Native) { Join-Path $Dest 'resources\app' } else { $Dest }
            $za.Dispose()
        } elseif (-not $Uninstall) { throw 'empty' }
    } catch { if (-not $Uninstall) { [System.Windows.MessageBox]::Show('This setup file is damaged or incomplete. Please download InkNote again.', 'InkNote Setup', 'OK', 'Error') | Out-Null; exit 1 } }
    finally { $fs.Dispose() }
}

function Show-Message([string]$Text, [string]$Icon = 'Information', [string]$Buttons = 'OK') {
    return [System.Windows.MessageBox]::Show($Text, "$AppName Setup", $Buttons, $Icon)
}

# ---------------------------------------------------------------- uninstall
if ($Uninstall) {
    if ((Show-Message "Remove InkNote from this computer?" 'Question' 'YesNo') -ne 'Yes') { exit 0 }
    try {
        $running = Get-Process -Name 'InkNote' -ErrorAction SilentlyContinue
        if ($running) { $running | Stop-Process -Force; Start-Sleep -Milliseconds 1200 }
        foreach ($f in @($StartLnk, $DeskLnk)) { if (Test-Path $f) { Remove-Item $f -Force } }
        if (Test-Path $Dest) { Remove-Item $Dest -Recurse -Force }
        # take InkNote out of "Open with" and the default-apps list again
        foreach ($k in @('HKCU:\Software\Classes\InkNote.pdf', 'HKCU:\Software\Classes\InkNote.docx', 'HKCU:\Software\Classes\InkNote.notebook', 'HKCU:\Software\Classes\inknote', 'HKCU:\Software\Classes\Applications\InkNote.exe', 'HKCU:\Software\InkNote')) {
            if (Test-Path $k) { Remove-Item $k -Recurse -Force -ErrorAction SilentlyContinue }
        }
        if (Test-Path $UninstKey) { Remove-Item $UninstKey -Recurse -Force -ErrorAction SilentlyContinue }
        Remove-ItemProperty -Path 'HKCU:\Software\RegisteredApplications' -Name 'InkNote' -ErrorAction SilentlyContinue
        Remove-ItemProperty -Path 'HKCU:\Software\Classes\.pdf\OpenWithProgids' -Name 'InkNote.pdf' -ErrorAction SilentlyContinue
        Remove-ItemProperty -Path 'HKCU:\Software\Classes\.docx\OpenWithProgids' -Name 'InkNote.docx' -ErrorAction SilentlyContinue
        Remove-ItemProperty -Path 'HKCU:\Software\Classes\.inknote\OpenWithProgids' -Name 'InkNote.notebook' -ErrorAction SilentlyContinue
        if ((Get-ItemProperty -Path 'HKCU:\Software\Classes\.inknote' -ErrorAction SilentlyContinue).'(default)' -eq 'InkNote.notebook') { Remove-Item 'HKCU:\Software\Classes\.inknote' -Recurse -Force -ErrorAction SilentlyContinue }
        $notes = Split-Path -Parent $Profile2
        if (Test-Path $notes) {
            $q = "Also delete all your notebooks?`n`nChoose No to keep them for a later reinstall."
            if ((Show-Message $q 'Warning' 'YesNo') -eq 'Yes') { Remove-Item $notes -Recurse -Force }
        }
        Show-Message 'InkNote was removed.' | Out-Null
    } catch {
        Show-Message ("Could not remove everything:`n`n" + $_.Exception.Message + "`n`nClose InkNote and try again.") 'Error' | Out-Null
        exit 1
    }
    exit 0
}

# ---------------------------------------------------------------- the work (runs in the background)
$Work = {
    param($sync, $cfg)
    $ErrorActionPreference = 'Stop'
    function Say([double]$pct, [string]$step, [string]$detail) { $sync.Target = $pct; if ($step) { $sync.Step = $step }; $sync.Detail = $detail }
    function Find-Browser {
        $roots = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) | Where-Object { $_ }
        foreach ($rel in @('Microsoft\Edge\Application\msedge.exe', 'Google\Chrome\Application\chrome.exe')) {
            foreach ($root in $roots) { $p = Join-Path $root $rel; if (Test-Path $p) { return $p } }
        }
        return $null
    }
    function Copy-App([double]$from, [double]$to) {
        New-Item -ItemType Directory -Force -Path $cfg.AppDir | Out-Null
        $files = @()
        foreach ($item in $cfg.Items) {
            $src = Join-Path $cfg.Source $item; $dst = Join-Path $cfg.AppDir $item
            if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
            if (Test-Path $src -PathType Container) { $files += Get-ChildItem -Path $src -Recurse -File | ForEach-Object { @{ From = $_.FullName; Rel = $_.FullName.Substring($cfg.Source.Length).TrimStart('\') } } }
            elseif (Test-Path $src) { $files += @{ From = $src; Rel = $item } }
        }
        $setupSrc = $cfg.SetupDir
        $files += Get-ChildItem -Path $setupSrc -File | Where-Object { $_.Extension -ne '.zip' } | ForEach-Object { @{ From = $_.FullName; Rel = 'setup\' + $_.Name } }
        $n = [Math]::Max(1, $files.Count); $i = 0
        foreach ($f in $files) {
            $target = Join-Path $cfg.AppDir $f.Rel
            $dir = Split-Path -Parent $target; if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
            Copy-Item -LiteralPath $f.From -Destination $target -Force
            $i++; if ($i % 4 -eq 0 -or $i -eq $n) { Say ($from + ($to - $from) * $i / $n) $null ("{0} of {1} files" -f $i, $n) }
        }
        if (-not (Test-Path (Join-Path $cfg.AppDir 'index.html'))) { throw 'The app files could not be copied. Extract the whole download first, then run setup again.' }
    }
    function New-AppShortcut([string]$Path, [string]$Target, [string]$AppArgs) {
        $shell = New-Object -ComObject WScript.Shell
        $lnk = $shell.CreateShortcut($Path)
        $lnk.TargetPath = $Target
        $lnk.Arguments = $AppArgs
        $lnk.WorkingDirectory = $cfg.Dest
        $lnk.IconLocation = (Join-Path $cfg.AppDir 'setup\inknote.ico')
        $lnk.Description = 'InkNote notebook'
        $lnk.Save()
    }
    function Expand-Part($entries, [string]$prefix, [string]$dest, [double]$from, [double]$to) {
        $total = 0L; foreach ($e in $entries) { $total += $e.Length }; if ($total -le 0) { $total = 1 }
        $done = 0L; $k = 0; $root = [System.IO.Path]::GetFullPath($dest)
        foreach ($e in $entries) {
            $rel = $e.FullName.Substring($prefix.Length); if (-not $rel) { continue }
            $out = [System.IO.Path]::GetFullPath((Join-Path $dest $rel))
            if (-not $out.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { continue }
            if ($rel.EndsWith('/')) { [void][System.IO.Directory]::CreateDirectory($out); continue }
            [void][System.IO.Directory]::CreateDirectory([System.IO.Path]::GetDirectoryName($out))
            [System.IO.Compression.ZipFileExtensions]::ExtractToFile($e, $out, $true)
            $done += $e.Length; $k++
            if ($k % 5 -eq 0) { Say ($from + ($to - $from) * $done / $total) $null ('{0:N0} of {1:N0} MB' -f ($done / 1MB), ($total / 1MB)) }
        }
    }
    function Add-Uninstaller([string]$target) {
        # a copy of the setup program without the app inside: it runs the same script to remove InkNote again
        $p = $cfg.Pkg; $un = Join-Path $cfg.Dest 'Uninstall InkNote.exe'
        $in = [System.IO.File]::Open($p.Path, 'Open', 'Read', 'ReadWrite'); $out = [System.IO.File]::Create($un)
        try {
            $buf = New-Object byte[] 65536
            $copy = { param($from, $len) [void]$in.Seek($from, 'Begin'); $left = $len; while ($left -gt 0) { $n = $in.Read($buf, 0, [int][Math]::Min($buf.Length, $left)); if ($n -le 0) { break }; $out.Write($buf, 0, $n); $left -= $n } }
            & $copy 0 $p.Ps1Off
            $ps1Off = $out.Position; & $copy $p.Ps1Off $p.Ps1Len
            $pngOff = $out.Position; & $copy $p.PngOff $p.PngLen
            $t = New-Object System.IO.MemoryStream; $t.Write([System.Text.Encoding]::ASCII.GetBytes('INKSETUP'), 0, 8)
            foreach ($v in @([long]$ps1Off, [long]$p.Ps1Len, [long]$pngOff, [long]$p.PngLen, [long]0)) { $t.Write([BitConverter]::GetBytes($v), 0, 8) }
            $out.Write($t.ToArray(), 0, 48)
        } finally { $in.Dispose(); $out.Dispose() }
        $size = [int]((Get-ChildItem $cfg.Dest -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum / 1KB)
        New-Item -Path $cfg.UninstKey -Force | Out-Null
        $vals = @{ DisplayName = 'InkNote'; DisplayVersion = [string]$cfg.Version; Publisher = 'InkNote'; InstallLocation = $cfg.Dest
                   DisplayIcon = (Join-Path $cfg.AppDir 'setup\inknote.ico'); UninstallString = ('"{0}" /uninstall' -f $un); QuietUninstallString = ('"{0}" /uninstall' -f $un) }
        foreach ($k in $vals.Keys) { New-ItemProperty -Path $cfg.UninstKey -Name $k -Value $vals[$k] -PropertyType String -Force | Out-Null }
        foreach ($k in @('NoModify', 'NoRepair')) { New-ItemProperty -Path $cfg.UninstKey -Name $k -Value 1 -PropertyType DWord -Force | Out-Null }
        New-ItemProperty -Path $cfg.UninstKey -Name 'EstimatedSize' -Value $size -PropertyType DWord -Force | Out-Null
    }
    try {
        $appArgs = ''
        if ($cfg.Pkg) {
            # everything comes straight out of InkNote Setup.exe
            Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
            $fs = [System.IO.File]::Open($cfg.Pkg.Path, 'Open', 'Read', 'ReadWrite')
            try {
                $zip = New-Object System.IO.Compression.ZipArchive((New-Object InkSetup.Part($fs, $cfg.Pkg.ZipOff, $cfg.Pkg.ZipLen)), 'Read')
                $rp = "runtime-$($cfg.Arch)/"; $rtE = @($zip.Entries | Where-Object { $_.FullName.StartsWith($rp) }); $appE = @($zip.Entries | Where-Object { $_.FullName.StartsWith('app/') })
                if ($rtE.Count) {
                    Say 3 'Closing InkNote if it is open' ''
                    $running = Get-Process -Name 'InkNote' -ErrorAction SilentlyContinue
                    if ($running) { $running | Stop-Process -Force; Start-Sleep -Milliseconds 1200 }
                    $we = $zip.GetEntry('app/setup/runtime.txt'); $want = ''; if ($we) { $r = New-Object System.IO.StreamReader($we.Open()); try { $want = $r.ReadToEnd().Trim() } finally { $r.Dispose() } }
                    $have = (Get-Content (Join-Path $cfg.Dest 'runtime.txt') -ErrorAction SilentlyContinue | Select-Object -First 1)
                    if (-not (Test-Path $cfg.Exe) -or $want -ne $have) {
                        Say 6 'Unpacking InkNote' 'Getting ready'
                        if (Test-Path $cfg.Dest) { Remove-Item $cfg.Dest -Recurse -Force }
                        New-Item -ItemType Directory -Force -Path $cfg.Dest | Out-Null
                        Expand-Part $rtE $rp $cfg.Dest 6 74
                        if (-not (Test-Path $cfg.Exe)) { throw 'InkNote could not be unpacked. Check that there is free disk space and run setup again.' }
                        Set-Content -Path (Join-Path $cfg.Dest 'runtime.txt') -Value $want
                    }
                    $target = $cfg.Exe
                } else {
                    Say 4 'Checking what InkNote needs' ''
                    $target = Find-Browser
                    if (-not $target) { throw 'InkNote needs Microsoft Edge (or Google Chrome), and neither was found. Install Microsoft Edge from https://www.microsoft.com/edge and run this setup again.' }
                    New-Item -ItemType Directory -Force -Path $cfg.Profile2 | Out-Null
                }
                Say 76 'Copying InkNote' ''
                New-Item -ItemType Directory -Force -Path $cfg.AppDir | Out-Null
                foreach ($item in ($cfg.Items + 'setup')) { $d = Join-Path $cfg.AppDir $item; if (Test-Path $d) { Remove-Item $d -Recurse -Force } }
                Expand-Part $appE 'app/' $cfg.AppDir 76 92
                $zip.Dispose()
            } finally { $fs.Dispose() }
            if (-not (Test-Path (Join-Path $cfg.AppDir 'index.html'))) { throw 'The app files could not be unpacked. Please download InkNote again.' }
            if (-not $rtE.Count) { $url = ([System.Uri](Join-Path $cfg.AppDir 'index.html')).AbsoluteUri; $appArgs = ('--app="{0}" --user-data-dir="{1}" --no-first-run --no-default-browser-check' -f $url, $cfg.Profile2) }
            Say 94 'Adding InkNote to Windows' ''
            Add-Uninstaller $target
        } elseif ($cfg.Native) {
            Say 3 'Closing InkNote if it is open' ''
            $running = Get-Process -Name 'InkNote' -ErrorAction SilentlyContinue
            if ($running) { $running | Stop-Process -Force; Start-Sleep -Milliseconds 1200 }
            $want = (Get-Content (Join-Path $cfg.SetupDir 'runtime.txt') -ErrorAction SilentlyContinue | Select-Object -First 1)
            $have = (Get-Content (Join-Path $cfg.Dest 'runtime.txt') -ErrorAction SilentlyContinue | Select-Object -First 1)
            if (-not (Test-Path $cfg.Exe) -or $want -ne $have) {
                Say 6 'Unpacking InkNote' 'Getting ready'
                if (Test-Path $cfg.Dest) { Remove-Item $cfg.Dest -Recurse -Force }
                New-Item -ItemType Directory -Force -Path $cfg.Dest | Out-Null
                Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
                $zip = [System.IO.Compression.ZipFile]::OpenRead($cfg.Zip)
                try {
                    $total = 0L; foreach ($e in $zip.Entries) { $total += $e.Length }; if ($total -le 0) { $total = 1 }
                    $done = 0L; $k = 0; $root = [System.IO.Path]::GetFullPath($cfg.Dest)
                    foreach ($e in $zip.Entries) {
                        $out = [System.IO.Path]::GetFullPath((Join-Path $cfg.Dest $e.FullName))
                        if (-not $out.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { continue }
                        if ($e.FullName.EndsWith('/') -or $e.FullName.EndsWith('\')) { [void][System.IO.Directory]::CreateDirectory($out); continue }
                        [void][System.IO.Directory]::CreateDirectory([System.IO.Path]::GetDirectoryName($out))
                        [System.IO.Compression.ZipFileExtensions]::ExtractToFile($e, $out, $true)
                        $done += $e.Length; $k++
                        if ($k % 6 -eq 0) { Say (6 + 72 * $done / $total) $null ('{0:N0} of {1:N0} MB' -f ($done / 1MB), ($total / 1MB)) }
                    }
                } finally { $zip.Dispose() }
                if (-not (Test-Path $cfg.Exe)) { throw 'InkNote could not be unpacked. Check that there is free disk space and run setup again.' }
                Set-Content -Path (Join-Path $cfg.Dest 'runtime.txt') -Value $want
            }
            Say 80 'Copying InkNote' ''
            Copy-App 80 94
            $target = $cfg.Exe
        } else {
            Say 4 'Checking what InkNote needs' ''
            $target = Find-Browser
            if (-not $target) {
                $winget = Get-Command winget -ErrorAction SilentlyContinue
                if ($winget) {
                    Say 8 'Installing Microsoft Edge' 'This can take a few minutes'
                    Start-Process -FilePath $winget.Source -ArgumentList 'install -e --id Microsoft.Edge --accept-source-agreements --accept-package-agreements --silent' -Wait -WindowStyle Hidden
                    $target = Find-Browser
                }
                if (-not $target) { throw 'InkNote needs Microsoft Edge (or Google Chrome), and neither was found. Install Microsoft Edge from https://www.microsoft.com/edge and run this setup again.' }
            }
            Say 30 'Copying InkNote' ''
            if ((Resolve-Path $cfg.Source).Path.TrimEnd('\') -ne $cfg.Dest.TrimEnd('\')) { Copy-App 30 90 }
            New-Item -ItemType Directory -Force -Path $cfg.Profile2 | Out-Null
            $url = ([System.Uri](Join-Path $cfg.AppDir 'index.html')).AbsoluteUri
            $appArgs = ('--app="{0}" --user-data-dir="{1}" --no-first-run --no-default-browser-check' -f $url, $cfg.Profile2)
        }
        Say 96 'Creating shortcuts' ''
        New-AppShortcut $cfg.StartLnk $target $appArgs
        if ($cfg.Desk) { New-AppShortcut $cfg.DeskLnk $target $appArgs }
        $sync.Launch = $target; $sync.LaunchArgs = $appArgs
        Say 100 'Finishing' ''
        $sync.Done = $true
    } catch {
        $sync.Error = $_.Exception.Message
        try { Add-Content -Path $cfg.Log -Value ((Get-Date).ToString('s') + '  ' + ($_ | Out-String)) } catch { }
    }
}

# ---------------------------------------------------------------- the window
[xml]$xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="InkNote Setup" Width="800" Height="490" WindowStyle="None" AllowsTransparency="True" Background="Transparent"
        ResizeMode="NoResize" WindowStartupLocation="CenterScreen" FontFamily="Segoe UI Variable Text, Segoe UI" UseLayoutRounding="True"
        TextOptions.TextFormattingMode="Ideal" SnapsToDevicePixels="True">
  <Window.Resources>
    <SolidColorBrush x:Key="Tx" Color="#F3F2F1"/>
    <SolidColorBrush x:Key="Tx2" Color="#B3B0AD"/>
    <SolidColorBrush x:Key="Line" Color="#3A3837"/>
    <Style x:Key="Primary" TargetType="Button">
      <Setter Property="Foreground" Value="White"/><Setter Property="FontSize" Value="14.5"/><Setter Property="FontWeight" Value="SemiBold"/>
      <Setter Property="Cursor" Value="Hand"/><Setter Property="Height" Value="44"/><Setter Property="Padding" Value="28,0"/>
      <Setter Property="Template"><Setter.Value>
        <ControlTemplate TargetType="Button">
          <Border x:Name="B" CornerRadius="12" Padding="{TemplateBinding Padding}">
            <Border.Background><LinearGradientBrush StartPoint="0,0" EndPoint="1,1"><GradientStop Color="#9A3FD6" Offset="0"/><GradientStop Color="#7719AA" Offset="1"/></LinearGradientBrush></Border.Background>
            <Border.Effect><DropShadowEffect Color="#7719AA" BlurRadius="22" ShadowDepth="4" Opacity="0.45"/></Border.Effect>
            <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
          </Border>
          <ControlTemplate.Triggers>
            <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="B" Property="Opacity" Value="0.9"/></Trigger>
            <Trigger Property="IsPressed" Value="True"><Setter TargetName="B" Property="Opacity" Value="0.78"/></Trigger>
          </ControlTemplate.Triggers>
        </ControlTemplate>
      </Setter.Value></Setter>
    </Style>
    <Style x:Key="Ghost" TargetType="Button">
      <Setter Property="Foreground" Value="#B3B0AD"/><Setter Property="FontSize" Value="14"/><Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Height" Value="44"/><Setter Property="Padding" Value="20,0"/>
      <Setter Property="Template"><Setter.Value>
        <ControlTemplate TargetType="Button">
          <Border x:Name="B" CornerRadius="12" Padding="{TemplateBinding Padding}" Background="Transparent" BorderBrush="#3A3837" BorderThickness="1">
            <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
          </Border>
          <ControlTemplate.Triggers>
            <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="B" Property="Background" Value="#2F2E2D"/><Setter Property="Foreground" Value="#F3F2F1"/></Trigger>
          </ControlTemplate.Triggers>
        </ControlTemplate>
      </Setter.Value></Setter>
    </Style>
    <Style x:Key="WinBtn" TargetType="Button">
      <Setter Property="Foreground" Value="#B3B0AD"/><Setter Property="Width" Value="34"/><Setter Property="Height" Value="30"/><Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Template"><Setter.Value>
        <ControlTemplate TargetType="Button">
          <Border x:Name="B" CornerRadius="8" Background="Transparent"><ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/></Border>
          <ControlTemplate.Triggers><Trigger Property="IsMouseOver" Value="True"><Setter TargetName="B" Property="Background" Value="#3A3837"/><Setter Property="Foreground" Value="#F3F2F1"/></Trigger></ControlTemplate.Triggers>
        </ControlTemplate>
      </Setter.Value></Setter>
    </Style>
    <Style x:Key="Toggle" TargetType="CheckBox">
      <Setter Property="Foreground" Value="#F3F2F1"/><Setter Property="FontSize" Value="14"/><Setter Property="Cursor" Value="Hand"/>
      <Setter Property="Template"><Setter.Value>
        <ControlTemplate TargetType="CheckBox">
          <Border x:Name="Row" Background="#262524" CornerRadius="12" Padding="16,12" BorderBrush="#33312F" BorderThickness="1">
            <Grid>
              <Grid.ColumnDefinitions><ColumnDefinition Width="*"/><ColumnDefinition Width="Auto"/></Grid.ColumnDefinitions>
              <ContentPresenter VerticalAlignment="Center"/>
              <Border x:Name="Track" Grid.Column="1" Width="42" Height="24" CornerRadius="12" Background="#3A3837">
                <Ellipse x:Name="Knob" Width="16" Height="16" Fill="#B3B0AD" HorizontalAlignment="Left" Margin="4,0,0,0"/>
              </Border>
            </Grid>
          </Border>
          <ControlTemplate.Triggers>
            <Trigger Property="IsChecked" Value="True">
              <Setter TargetName="Track" Property="Background" Value="#8B2FC9"/>
              <Setter TargetName="Knob" Property="Fill" Value="White"/>
              <Setter TargetName="Knob" Property="HorizontalAlignment" Value="Right"/>
              <Setter TargetName="Knob" Property="Margin" Value="0,0,4,0"/>
            </Trigger>
            <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="Row" Property="Background" Value="#2C2B2A"/></Trigger>
          </ControlTemplate.Triggers>
        </ControlTemplate>
      </Setter.Value></Setter>
    </Style>
  </Window.Resources>

  <Border x:Name="Root" Margin="18" CornerRadius="16" Background="#1C1B1A" BorderBrush="#33312F" BorderThickness="1" Opacity="0" RenderTransformOrigin="0.5,0.5">
    <Border.Effect><DropShadowEffect BlurRadius="28" ShadowDepth="6" Opacity="0.55" Color="Black"/></Border.Effect>
    <Border.RenderTransform><ScaleTransform x:Name="RootScale" ScaleX="0.97" ScaleY="0.97"/></Border.RenderTransform>
    <Grid>
      <Grid.ColumnDefinitions><ColumnDefinition Width="300"/><ColumnDefinition Width="*"/></Grid.ColumnDefinitions>

      <!-- the picture side -->
      <Border Grid.Column="0" CornerRadius="15,0,0,15" ClipToBounds="True">
        <Border.Background>
          <LinearGradientBrush StartPoint="0,0" EndPoint="1,1">
            <GradientStop Color="#8B2FC9" Offset="0"/><GradientStop Color="#5C1385" Offset="0.55"/><GradientStop Color="#2A0F3D" Offset="1"/>
          </LinearGradientBrush>
        </Border.Background>
        <Grid>
          <Rectangle>
            <Rectangle.Fill>
              <DrawingBrush TileMode="Tile" Viewport="0,0,22,22" ViewportUnits="Absolute" Opacity="0.16">
                <DrawingBrush.Drawing><GeometryDrawing Brush="White"><GeometryDrawing.Geometry><EllipseGeometry Center="11,11" RadiusX="1.2" RadiusY="1.2"/></GeometryDrawing.Geometry></GeometryDrawing></DrawingBrush.Drawing>
              </DrawingBrush>
            </Rectangle.Fill>
          </Rectangle>
          <Ellipse Width="420" Height="420" Margin="-160,-170,0,0" HorizontalAlignment="Left" VerticalAlignment="Top">
            <Ellipse.Fill><RadialGradientBrush><GradientStop Color="#55D9B3FF" Offset="0"/><GradientStop Color="#00D9B3FF" Offset="1"/></RadialGradientBrush></Ellipse.Fill>
          </Ellipse>
          <Path x:Name="Stroke" Stroke="White" StrokeThickness="10" StrokeStartLineCap="Round" StrokeEndLineCap="Round" Opacity="0.13"
                Data="M -20,330 C 40,250 90,420 150,330 S 260,250 330,300" StrokeDashArray="60 60" StrokeDashOffset="60"/>
          <Path Stroke="White" StrokeThickness="3" StrokeStartLineCap="Round" StrokeEndLineCap="Round" Opacity="0.10" Data="M -20,370 C 60,310 110,440 180,370 S 270,320 330,350"/>
          <StackPanel Margin="34,0,24,0" VerticalAlignment="Center">
            <Border Width="88" Height="88" CornerRadius="22" HorizontalAlignment="Left">
              <Border.Effect><DropShadowEffect BlurRadius="26" ShadowDepth="6" Opacity="0.5" Color="#1A0626"/></Border.Effect>
              <Image x:Name="Logo" Width="88" Height="88" RenderOptions.BitmapScalingMode="HighQuality"/>
            </Border>
            <TextBlock Text="InkNote" Foreground="White" FontSize="38" FontWeight="SemiBold" Margin="0,22,0,0" FontFamily="Segoe UI Variable Display, Segoe UI"/>
            <TextBlock x:Name="Ver" Foreground="#D9C4EC" FontSize="13" Margin="2,2,0,0"/>
            <TextBlock Text="Ink, notes, PDFs and diagrams on one endless page." Foreground="#EBDDF7" FontSize="14" TextWrapping="Wrap" Margin="2,22,0,0" LineHeight="21"/>
          </StackPanel>
        </Grid>
      </Border>

      <!-- the content side -->
      <Grid Grid.Column="1" x:Name="Side" Background="Transparent">
        <StackPanel Orientation="Horizontal" HorizontalAlignment="Right" VerticalAlignment="Top" Margin="0,10,10,0" Panel.ZIndex="5">
          <Button x:Name="BtnMin" Style="{StaticResource WinBtn}"><Path Data="M0,0 L10,0" Stroke="{Binding Foreground, RelativeSource={RelativeSource AncestorType=Button}}" StrokeThickness="1.2"/></Button>
          <Button x:Name="BtnX" Style="{StaticResource WinBtn}"><Path Data="M0,0 L10,10 M10,0 L0,10" Stroke="{Binding Foreground, RelativeSource={RelativeSource AncestorType=Button}}" StrokeThickness="1.2"/></Button>
        </StackPanel>

        <!-- page 1: ready -->
        <Grid x:Name="PageReady" Margin="40,44,40,32">
          <Grid.RowDefinitions><RowDefinition Height="Auto"/><RowDefinition Height="Auto"/><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
          <TextBlock x:Name="ReadyTitle" Text="Ready to install" Foreground="{StaticResource Tx}" FontSize="26" FontWeight="SemiBold" FontFamily="Segoe UI Variable Display, Segoe UI"/>
          <TextBlock Grid.Row="1" Foreground="{StaticResource Tx2}" FontSize="13.5" TextWrapping="Wrap" Margin="0,10,0,0" LineHeight="20"
                     Text="Takes about half a minute and needs no administrator password. Your notebooks stay on this computer and are never touched by updates."/>
          <StackPanel Grid.Row="2" Margin="0,22,0,0">
            <CheckBox x:Name="ChkDesk" Style="{StaticResource Toggle}" IsChecked="True" Content="Put a shortcut on the desktop" Margin="0,0,0,10"/>
            <CheckBox x:Name="ChkRun" Style="{StaticResource Toggle}" IsChecked="True" Content="Open InkNote when it is done"/>
            <TextBlock x:Name="Where" Foreground="#8A8886" FontSize="12" Margin="2,14,0,0" TextTrimming="CharacterEllipsis"/>
          </StackPanel>
          <StackPanel Grid.Row="3" Orientation="Horizontal" HorizontalAlignment="Right">
            <Button x:Name="BtnCancel" Style="{StaticResource Ghost}" Content="Cancel" Margin="0,0,12,0"/>
            <Button x:Name="BtnInstall" Style="{StaticResource Primary}" Content="Install"/>
          </StackPanel>
        </Grid>

        <!-- page 2: working -->
        <Grid x:Name="PageWork" Margin="40,44,40,32" Visibility="Collapsed" Opacity="0">
          <Grid.RowDefinitions><RowDefinition Height="Auto"/><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
          <TextBlock Text="Installing InkNote" Foreground="{StaticResource Tx}" FontSize="26" FontWeight="SemiBold" FontFamily="Segoe UI Variable Display, Segoe UI"/>
          <StackPanel Grid.Row="1" VerticalAlignment="Center">
            <Grid>
              <TextBlock x:Name="StepText" Text="Getting ready" Foreground="{StaticResource Tx}" FontSize="15"/>
              <TextBlock x:Name="PctText" Text="0%" Foreground="#C9A0E8" FontSize="15" FontWeight="SemiBold" HorizontalAlignment="Right"/>
            </Grid>
            <Border x:Name="Track" Height="8" CornerRadius="4" Background="#2D2C2B" Margin="0,14,0,0" ClipToBounds="True">
              <Grid HorizontalAlignment="Left">
                <Border x:Name="Fill" Width="0" CornerRadius="4">
                  <Border.Background><LinearGradientBrush StartPoint="0,0" EndPoint="1,0"><GradientStop Color="#7719AA" Offset="0"/><GradientStop Color="#C9A0E8" Offset="1"/></LinearGradientBrush></Border.Background>
                </Border>
                <Border x:Name="Shine" Width="90" CornerRadius="4" HorizontalAlignment="Left" Opacity="0.55">
                  <Border.Background><LinearGradientBrush StartPoint="0,0" EndPoint="1,0"><GradientStop Color="#00FFFFFF" Offset="0"/><GradientStop Color="#99FFFFFF" Offset="0.5"/><GradientStop Color="#00FFFFFF" Offset="1"/></LinearGradientBrush></Border.Background>
                  <Border.RenderTransform><TranslateTransform x:Name="ShineX" X="-90"/></Border.RenderTransform>
                </Border>
              </Grid>
            </Border>
            <TextBlock x:Name="DetailText" Foreground="#8A8886" FontSize="12.5" Margin="0,12,0,0" TextTrimming="CharacterEllipsis"/>
          </StackPanel>
          <TextBlock Grid.Row="2" Foreground="#8A8886" FontSize="12.5" TextWrapping="Wrap" Text="You can keep working. This window closes by itself when InkNote opens."/>
        </Grid>

        <!-- page 3: done -->
        <Grid x:Name="PageDone" Margin="40,44,40,32" Visibility="Collapsed" Opacity="0">
          <Grid.RowDefinitions><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
          <StackPanel VerticalAlignment="Center" HorizontalAlignment="Center">
            <Grid Width="84" Height="84" HorizontalAlignment="Center" RenderTransformOrigin="0.5,0.5">
              <Grid.RenderTransform><ScaleTransform x:Name="CheckScale" ScaleX="0.4" ScaleY="0.4"/></Grid.RenderTransform>
              <Ellipse><Ellipse.Fill><LinearGradientBrush StartPoint="0,0" EndPoint="1,1"><GradientStop Color="#9A3FD6" Offset="0"/><GradientStop Color="#7719AA" Offset="1"/></LinearGradientBrush></Ellipse.Fill>
                <Ellipse.Effect><DropShadowEffect Color="#7719AA" BlurRadius="30" ShadowDepth="0" Opacity="0.6"/></Ellipse.Effect></Ellipse>
              <Path Data="M 25,43 L 37,55 L 60,31" Stroke="White" StrokeThickness="5.5" StrokeStartLineCap="Round" StrokeEndLineCap="Round" StrokeLineJoin="Round"/>
            </Grid>
            <TextBlock Text="InkNote is ready" Foreground="{StaticResource Tx}" FontSize="26" FontWeight="SemiBold" HorizontalAlignment="Center" Margin="0,22,0,0" FontFamily="Segoe UI Variable Display, Segoe UI"/>
            <TextBlock x:Name="DoneText" Foreground="{StaticResource Tx2}" FontSize="13.5" HorizontalAlignment="Center" TextAlignment="Center" TextWrapping="Wrap" Margin="0,8,0,0" Text="Find it in the Start menu any time."/>
          </StackPanel>
          <StackPanel Grid.Row="1" Orientation="Horizontal" HorizontalAlignment="Right">
            <Button x:Name="BtnClose" Style="{StaticResource Ghost}" Content="Close" Margin="0,0,12,0"/>
            <Button x:Name="BtnOpen" Style="{StaticResource Primary}" Content="Open InkNote"/>
          </StackPanel>
        </Grid>

        <!-- page 4: problem -->
        <Grid x:Name="PageErr" Margin="40,44,40,32" Visibility="Collapsed" Opacity="0">
          <Grid.RowDefinitions><RowDefinition Height="Auto"/><RowDefinition Height="*"/><RowDefinition Height="Auto"/></Grid.RowDefinitions>
          <TextBlock Text="Setup did not finish" Foreground="{StaticResource Tx}" FontSize="26" FontWeight="SemiBold" FontFamily="Segoe UI Variable Display, Segoe UI"/>
          <Border Grid.Row="1" Background="#2A2020" BorderBrush="#5A3434" BorderThickness="1" CornerRadius="12" Padding="16" Margin="0,20,0,20" VerticalAlignment="Top">
            <TextBlock x:Name="ErrText" Foreground="#F3D6D6" FontSize="13.5" TextWrapping="Wrap" LineHeight="20"/>
          </Border>
          <StackPanel Grid.Row="2" Orientation="Horizontal" HorizontalAlignment="Right">
            <Button x:Name="BtnErrClose" Style="{StaticResource Ghost}" Content="Close" Margin="0,0,12,0"/>
            <Button x:Name="BtnRetry" Style="{StaticResource Primary}" Content="Try again"/>
          </StackPanel>
        </Grid>
      </Grid>
    </Grid>
  </Border>
</Window>
'@

$win = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $xaml))
$ui = @{}
foreach ($n in 'Root','RootScale','Logo','Ver','Stroke','PageReady','PageWork','PageDone','PageErr','ChkDesk','ChkRun','Where','BtnCancel','BtnInstall','BtnMin','BtnX',
               'StepText','PctText','Track','Fill','Shine','ShineX','DetailText','CheckScale','DoneText','BtnClose','BtnOpen','ErrText','BtnErrClose','BtnRetry','ReadyTitle') { $ui[$n] = $win.FindName($n) }

$icoPng = Join-Path $PSScriptRoot 'icon.png'
if (Test-Path $icoPng) { $bmp = New-Object Windows.Media.Imaging.BitmapImage; $bmp.BeginInit(); $bmp.UriSource = New-Object Uri($icoPng); $bmp.CacheOption = 'OnLoad'; $bmp.EndInit(); $ui.Logo.Source = $bmp; $win.Icon = $bmp }
$ui.Ver.Text = if ($Version) { "Version $Version" } else { '' }
$ui.Where.Text = 'Installs to ' + $Dest
if (Test-Path $Exe) { $ui.ReadyTitle.Text = 'Ready to update'; $ui.BtnInstall.Content = 'Update' }

# ---------------------------------------------------------------- motion helpers
function New-Ease([string]$kind = 'Cubic') {
    $e = if ($kind -eq 'Back') { New-Object Windows.Media.Animation.BackEase -Property @{ Amplitude = 0.45 } } else { New-Object Windows.Media.Animation.CubicEase }
    $e.EasingMode = 'EaseOut'; return $e
}
function Animate($target, $prop, [double]$to, [int]$ms, [string]$ease = 'Cubic', $from = $null) {
    $a = New-Object Windows.Media.Animation.DoubleAnimation
    if ($null -ne $from) { $a.From = [double]$from }
    $a.To = $to; $a.Duration = [Windows.Duration][TimeSpan]::FromMilliseconds($ms); $a.EasingFunction = New-Ease $ease
    $target.BeginAnimation($prop, $a)
}
$OP = [Windows.UIElement]::OpacityProperty
function Show-Page($page) {
    foreach ($p in @($ui.PageReady, $ui.PageWork, $ui.PageDone, $ui.PageErr)) {
        if ($p -ne $page -and $p.Visibility -eq 'Visible') { $p.BeginAnimation($OP, $null); $p.Visibility = 'Collapsed'; $p.Opacity = 0 }
    }
    $tt = New-Object Windows.Media.TranslateTransform 0, 14
    $page.RenderTransform = $tt; $page.Visibility = 'Visible'
    Animate $page $OP 1 320 'Cubic' 0
    Animate $tt ([Windows.Media.TranslateTransform]::YProperty) 0 380 'Cubic' 14
}

# ---------------------------------------------------------------- behaviour
$win.Add_MouseLeftButtonDown({ param($s, $e) if ($e.ButtonState -eq 'Pressed') { try { $win.DragMove() } catch { } } })
$ui.BtnMin.Add_Click({ $win.WindowState = 'Minimized' })
$busy = $false
$closeNow = { if (-not $script:busy) { Animate $ui.Root $OP 0 160; $t = New-Object Windows.Threading.DispatcherTimer; $t.Interval = [TimeSpan]::FromMilliseconds(170); $t.Add_Tick({ $this.Stop(); $win.Close() }); $t.Start() } }
$ui.BtnX.Add_Click($closeNow); $ui.BtnCancel.Add_Click($closeNow); $ui.BtnClose.Add_Click($closeNow); $ui.BtnErrClose.Add_Click($closeNow)

$win.Add_ContentRendered({
    if ($Update) { $ui.ChkRun.IsChecked = $true; $ui.ChkDesk.IsChecked = (Test-Path $DeskLnk); & $startWork }   # started by InkNote's updater: go straight on
    Animate $ui.Root $OP 1 380
    Animate $ui.RootScale ([Windows.Media.ScaleTransform]::ScaleXProperty) 1 460
    Animate $ui.RootScale ([Windows.Media.ScaleTransform]::ScaleYProperty) 1 460
    Animate $ui.Stroke ([Windows.Shapes.Shape]::StrokeDashOffsetProperty) 0 1400 'Cubic' 60
})

$sync = [hashtable]::Synchronized(@{})
$shown = 0.0
$timer = New-Object Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(16)
$shinePos = -90.0

function Start-App {
    try { if ($sync.LaunchArgs) { Start-Process -FilePath $sync.Launch -ArgumentList $sync.LaunchArgs } else { Start-Process -FilePath $sync.Launch } } catch { }
}

$timer.Add_Tick({
    $target = [double]($sync.Target -as [double])
    $script:shown += ($target - $script:shown) * 0.12            # glides toward where the work really is
    if ($target - $script:shown -lt 0.05) { $script:shown = $target }
    $w = $ui.Track.ActualWidth * $script:shown / 100
    $ui.Fill.Width = [Math]::Max(0, $w)
    $ui.PctText.Text = ('{0}%' -f [int][Math]::Floor($script:shown))
    if ($sync.Step) { $ui.StepText.Text = $sync.Step }
    $ui.DetailText.Text = [string]$sync.Detail
    $script:shinePos += 4; if ($script:shinePos -gt [Math]::Max(120, $w)) { $script:shinePos = -90 }
    $ui.ShineX.X = $script:shinePos; $ui.Shine.Visibility = if ($w -gt 20) { 'Visible' } else { 'Hidden' }

    if ($sync.Error) {
        $timer.Stop(); $script:busy = $false
        $ui.ErrText.Text = $sync.Error + "`n`nA log was saved to $Log"
        Show-Page $ui.PageErr
    } elseif ($sync.Done -and $script:shown -ge 99.5) {
        $timer.Stop(); $script:busy = $false
        Show-Page $ui.PageDone
        Animate $ui.CheckScale ([Windows.Media.ScaleTransform]::ScaleXProperty) 1 520 'Back' 0.4
        Animate $ui.CheckScale ([Windows.Media.ScaleTransform]::ScaleYProperty) 1 520 'Back' 0.4
        if ($ui.ChkRun.IsChecked) {
            $ui.DoneText.Text = 'Opening InkNote...'
            Start-App
            $t = New-Object Windows.Threading.DispatcherTimer; $t.Interval = [TimeSpan]::FromMilliseconds(1600)
            $t.Add_Tick({ $this.Stop(); Animate $ui.Root $OP 0 220; $t2 = New-Object Windows.Threading.DispatcherTimer; $t2.Interval = [TimeSpan]::FromMilliseconds(230); $t2.Add_Tick({ $this.Stop(); $win.Close() }); $t2.Start() })
            $t.Start()
        }
    }
})

$ui.BtnOpen.Add_Click({ Start-App; & $closeNow })

$startWork = {
    $script:busy = $true; $script:shown = 0.0
    foreach ($k in @('Target','Step','Detail','Done','Error','Launch','LaunchArgs')) { $sync.Remove($k) }
    $sync.Target = 1; $sync.Step = 'Getting ready'
    Show-Page $ui.PageWork
    $cfg = @{ Source = $Source; Dest = $Dest; AppDir = $AppDir; Exe = $Exe; Zip = $Zip; Native = $Native; SetupDir = $PSScriptRoot; Items = $Items
              StartLnk = $StartLnk; DeskLnk = $DeskLnk; Desk = [bool]$ui.ChkDesk.IsChecked; Profile2 = $Profile2; Log = $Log
              Pkg = $Pkg; Arch = $Arch; UninstKey = $UninstKey; Version = $Version }
    $rs = [runspacefactory]::CreateRunspace(); $rs.ApartmentState = 'STA'; $rs.Open()
    $ps = [powershell]::Create(); $ps.Runspace = $rs
    [void]$ps.AddScript($Work).AddArgument($sync).AddArgument($cfg)
    [void]$ps.BeginInvoke()
    $timer.Start()
}
$ui.BtnInstall.Add_Click($startWork)
$ui.BtnRetry.Add_Click($startWork)
$win.Add_Closing({ param($s, $e) if ($script:busy) { $e.Cancel = $true } })

try {
    [void]$win.ShowDialog()
} catch {
    try { Add-Content -Path $Log -Value ((Get-Date).ToString('s') + '  ' + ($_ | Out-String)) } catch { }
    [System.Windows.Forms.MessageBox]::Show("Setup could not start:`n`n" + $_.Exception.Message, 'InkNote Setup', 'OK', 'Error') | Out-Null
    exit 1
}
exit 0
