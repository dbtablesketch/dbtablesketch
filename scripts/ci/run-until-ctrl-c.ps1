# Starts a program on Windows in a console of its own, and presses Ctrl+C there once a line comes on
# standard input (scripts/ci/page-server.ts). Nothing else sends a real Ctrl+C: a signal from another
# program ends a Windows program at once, and in a shared console Ctrl+C reaches the runner too.
# Writes the program's id to process-id.txt and its exit code to exit-code.txt in the log folder.
param(
  [Parameter(Mandatory)][string]$ProgramPath,
  [Parameter(Mandatory)][string]$WorkingFolder,
  [Parameter(Mandatory)][string]$LogFolder,
  [string]$ProgramArguments = ""
)
$ErrorActionPreference = "Stop"

Add-Type -Namespace DBTableSketch -Name WindowsConsole -MemberDefinition @"
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool FreeConsole();
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool AttachConsole(uint processId);
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool SetConsoleCtrlHandler(IntPtr handler, bool isAdded);
[DllImport("kernel32.dll", SetLastError = true)] public static extern bool GenerateConsoleCtrlEvent(uint controlEvent, uint processGroupId);
"@

$startOptions = @{
  FilePath               = $ProgramPath
  WorkingDirectory       = $WorkingFolder
  WindowStyle            = "Hidden"
  PassThru               = $true
  RedirectStandardOutput = Join-Path $LogFolder "output.log"
  RedirectStandardError  = Join-Path $LogFolder "errors.log"
}
if ($ProgramArguments -ne "") {
  $startOptions.ArgumentList = $ProgramArguments
}
$program = Start-Process @startOptions
# Without the handle the exit code is not known later.
$null = $program.Handle
[IO.File]::WriteAllText((Join-Path $LogFolder "process-id.txt"), "$($program.Id)")

$null = [Console]::In.ReadLine()
if (-not $program.HasExited) {
  $null = [DBTableSketch.WindowsConsole]::FreeConsole()
  if (-not [DBTableSketch.WindowsConsole]::AttachConsole([uint32]$program.Id)) {
    throw "Cannot join the program's console."
  }
  # This script is in that console now, and has to live on.
  $null = [DBTableSketch.WindowsConsole]::SetConsoleCtrlHandler([IntPtr]::Zero, $true)
  if (-not [DBTableSketch.WindowsConsole]::GenerateConsoleCtrlEvent(0, 0)) {
    throw "Cannot press Ctrl+C."
  }
}
$program.WaitForExit()
[IO.File]::WriteAllText((Join-Path $LogFolder "exit-code.txt"), "$($program.ExitCode)")
