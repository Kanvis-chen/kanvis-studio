$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$BundledNode = Join-Path $ProjectRoot "runtime\node.exe"
$CodexNode = "C:\Users\Administrator\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
$ViteCli = Join-Path $ProjectRoot "node_modules\vite\bin\vite.js"
$Url = "http://127.0.0.1:41735"

if (-not (Test-Path -LiteralPath $ViteCli)) {
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show(
    "本地运行依赖不完整，请重新安装动效组件预览台。",
    "动效组件预览台"
  ) | Out-Null
  exit 1
}

if (Test-Path -LiteralPath $BundledNode) {
  $NodeExecutable = $BundledNode
} elseif (Test-Path -LiteralPath $CodexNode) {
  $NodeExecutable = $CodexNode
} else {
  $NodeExecutable = (Get-Command node -ErrorAction Stop).Source
}

try {
  Invoke-WebRequest -Uri "$Url/api/health" -UseBasicParsing -TimeoutSec 1 | Out-Null
} catch {
  Start-Process `
    -FilePath $NodeExecutable `
    -ArgumentList @($ViteCli, "--config", "local-vite.config.ts", "--host", "127.0.0.1", "--port", "41735") `
    -WorkingDirectory $ProjectRoot `
    -WindowStyle Hidden

  $Ready = $false
  for ($Attempt = 0; $Attempt -lt 60; $Attempt++) {
    Start-Sleep -Milliseconds 500
    try {
      Invoke-WebRequest -Uri "$Url/api/health" -UseBasicParsing -TimeoutSec 1 | Out-Null
      $Ready = $true
      break
    } catch {
      # Continue waiting for the local-only service.
    }
  }

  if (-not $Ready) {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show(
      "本地服务启动超时，请检查端口 41735 是否被其他程序占用。",
      "动效组件预览台"
    ) | Out-Null
    exit 1
  }
}

Start-Process $Url
