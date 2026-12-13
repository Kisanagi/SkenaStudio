$ErrorActionPreference = "Stop"
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) {
  Write-Host "csc.exe not found; skipping Windows UIA sidecar compilation on non-Windows host."
  exit 0
}

$outDir = Join-Path $PSScriptRoot "bin"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$outExe = Join-Path $outDir "SkenaDesktopAgent.exe"
$srcCs = Join-Path $PSScriptRoot "SkenaDesktopAgent.cs"

$netDir = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319"
$wpfDir = Join-Path $netDir "WPF"

& $csc `
  /nologo `
  /target:exe `
  /optimize+ `
  /out:$outExe `
  /r:"$wpfDir\UIAutomationClient.dll" `
  /r:"$wpfDir\UIAutomationTypes.dll" `
  /r:"$wpfDir\WindowsBase.dll" `
  /r:"$netDir\System.Web.Extensions.dll" `
  /r:"$netDir\System.Windows.Forms.dll" `
  /r:"$netDir\System.Drawing.dll" `
  $srcCs

if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
Write-Host "Built $outExe"
