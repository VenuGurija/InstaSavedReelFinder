# Reads waiting reels automatically, every few hours while you are signed in to Windows.
#   npm run schedule              set up, every 3 hours
#   npm run schedule -- -Hours 6  change the interval
#   npm run schedule -- -Remove   stop
param([ValidateRange(1, 23)][int]$Hours = 3, [switch]$Remove, [string]$TaskName = 'InstaSavedReelFinder worker')
$ErrorActionPreference = 'Stop'

if ($Remove) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Output "Removed. Reels are now only read when you run: npm run worker"
  exit
}

$project = Split-Path $PSScriptRoot -Parent
$node = (Get-Command node.exe).Source
# conhost --headless keeps a black window from flashing up at every run.
$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\conhost.exe" `
  -Argument "--headless `"$node`" --import tsx worker/index.ts --log" -WorkingDirectory $project
$repeat = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Hours $Hours)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -MultipleInstances IgnoreNew `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1)

$user = "$env:USERDOMAIN\$env:USERNAME"
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive
$task = @{ TaskName = $TaskName; Action = $action; Settings = $settings; Principal = $principal; Force = $true }
try {
  Register-ScheduledTask @task -Trigger $repeat, (New-ScheduledTaskTrigger -AtLogOn -User $user) | Out-Null
  Write-Output "Set up: every $Hours hours, and when you sign in to Windows. Results are in worker.log."
} catch {
  # Some PCs only let administrators add a sign-in trigger. Missed runs still catch up without it.
  Register-ScheduledTask @task -Trigger $repeat | Out-Null
  Write-Output "Set up: every $Hours hours. A run missed while the PC was off starts soon after you sign in. Results are in worker.log."
}
