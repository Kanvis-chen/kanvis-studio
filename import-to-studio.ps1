param(
    [Parameter(Mandatory = $true)]
    [string]$FilePath,

    [string]$StudioUrl = "http://127.0.0.1:41735",

    [switch]$StartStudio
)

$ErrorActionPreference = "Stop"
$resolvedFile = (Resolve-Path -LiteralPath $FilePath).Path
$extension = [IO.Path]::GetExtension($resolvedFile).ToLowerInvariant()

if ($extension -notin @(".tsx", ".jsx")) {
    throw "只支持 .tsx 或 .jsx 文件：$resolvedFile"
}

function Test-Studio {
    try {
        $health = Invoke-RestMethod -Uri "$StudioUrl/api/health" -Method Get -TimeoutSec 2
        return $health.ok -eq $true
    }
    catch {
        return $false
    }
}

if (-not (Test-Studio)) {
    if (-not $StartStudio) {
        throw "本地工作台未运行。先打开桌面快捷方式，或使用 -StartStudio。"
    }

    $studioRoot = Join-Path $env:LOCALAPPDATA "MotionComponentStudio"
    $launcherCandidates = @(
        (Join-Path $studioRoot "launcher.ps1"),
        (Join-Path $studioRoot "启动动效组件预览台.ps1"),
        (Join-Path $studioRoot "local-launcher.ps1")
    )
    $launcher = $launcherCandidates |
        Where-Object { Test-Path -LiteralPath $_ } |
        Select-Object -First 1
    if (-not $launcher) {
        throw "找不到本地工作台启动器：$studioRoot"
    }

    Start-Process powershell.exe -WindowStyle Hidden -ArgumentList @(
        "-ExecutionPolicy", "Bypass",
        "-File", "`"$launcher`""
    )

    $ready = $false
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        Start-Sleep -Milliseconds 250
        if (Test-Studio) {
            $ready = $true
            break
        }
    }

    if (-not $ready) {
        throw "本地工作台启动超时：$StudioUrl"
    }
}

$source = [IO.File]::ReadAllText($resolvedFile)
$payload = @{
    filename = [IO.Path]::GetFileName($resolvedFile)
    code = $source
} | ConvertTo-Json -Depth 8

$result = Invoke-RestMethod `
    -Uri "$StudioUrl/api/auto-import" `
    -Method Post `
    -ContentType "application/json; charset=utf-8" `
    -Body $payload `
    -TimeoutSec 30

[PSCustomObject]@{
    ok = $result.ok
    filename = $result.filename
    activeComponentId = $result.activeComponentId
    sourceIncludesVideo = $result.sourceIncludesVideo
}
