#Requires -Version 5.1
<#
一键上传项目当前修改到 GitHub 仓库。

用法（在项目目录或任意位置运行都可以）：
  pwsh -ExecutionPolicy Bypass -File .\push-to-github.ps1

首次推送可能需要通过 Git Credential Manager 登录 GitHub。
提交时会自动排除 .gitignore 中的备份、dist、测试日志和压缩包。
#>
[CmdletBinding()]
param(
    [string]$RepoUrl = 'https://github.com/flymachine2077/video-seek-mouse.git',
    [string]$Message = ''
)

$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $projectDir

function Invoke-Git {
    param([Parameter(Mandatory = $true)][string[]]$GitArgs)
    & git @GitArgs
    if ($LASTEXITCODE -ne 0) {
        throw "Git 命令失败（退出码 $LASTEXITCODE）：git $($GitArgs -join ' ')"
    }
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw '未找到 git，请先安装 Git for Windows。'
}
if (-not (Test-Path -LiteralPath (Join-Path $projectDir 'extension\manifest.json'))) {
    throw '当前目录不正确：没有找到 extension\manifest.json。'
}

# 读取远程默认分支；空仓库或读取失败时使用 main。
$branch = 'main'
$symref = @(& git ls-remote --symref $RepoUrl HEAD 2>$null)
if ($LASTEXITCODE -eq 0) {
    $line = $symref | Where-Object { $_ -match '^ref:\s+refs/heads/(\S+)\s+HEAD$' } | Select-Object -First 1
    if ($line -and $line -match '^ref:\s+refs/heads/(\S+)\s+HEAD$') {
        $branch = $Matches[1]
    }
}

if (-not (Test-Path -LiteralPath (Join-Path $projectDir '.git'))) {
    Invoke-Git -GitArgs @('init', '-b', 'main')
    Write-Host '已初始化本地 Git 仓库。'
}

$origin = @(& git remote 2>$null)
if ($LASTEXITCODE -ne 0) {
    throw '无法读取 Git 远程配置。'
}
if ($origin -contains 'origin') {
    Invoke-Git -GitArgs @('remote', 'set-url', 'origin', $RepoUrl)
} else {
    Invoke-Git -GitArgs @('remote', 'add', 'origin', $RepoUrl)
}

$remoteHead = @(& git ls-remote --heads origin $branch 2>$null)
if ($LASTEXITCODE -ne 0) {
    throw '无法连接 GitHub 仓库。请检查网络、仓库地址以及 GitHub 登录状态。'
}

if ($remoteHead.Count -gt 0) {
    # 只移动 HEAD 和索引，不覆盖当前工作区的本地修改。
    Invoke-Git -GitArgs @('fetch', 'origin', $branch)
    Invoke-Git -GitArgs @('reset', '--mixed', "origin/$branch")
}

$name = ((& git config user.name 2>$null) | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or -not $name) {
    Invoke-Git -GitArgs @('config', 'user.name', 'flymachine2077')
}
$email = ((& git config user.email 2>$null) | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or -not $email) {
    Invoke-Git -GitArgs @('config', 'user.email', 'flymachine2077@users.noreply.github.com')
}

Invoke-Git -GitArgs @('add', '-A')
$staged = @(& git diff --cached --name-only)
if ($LASTEXITCODE -ne 0) {
    throw '无法读取 Git 暂存区。'
}
if ($staged.Count -eq 0) {
    Write-Host '没有检测到需要提交的修改，仓库已经是最新状态。'
    return
}

Write-Host "准备提交 $($staged.Count) 个文件："
& git diff --cached --stat
if ($LASTEXITCODE -ne 0) {
    throw '无法显示暂存区改动。'
}

if (-not $Message) {
    $Message = 'Update ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
}
Invoke-Git -GitArgs @('commit', '-m', $Message)

Write-Host '正在推送到 GitHub；如弹窗请完成 GitHub 登录...'
Invoke-Git -GitArgs @('push', 'origin', "HEAD:$branch")

$sha = ((& git rev-parse --short HEAD) | Out-String).Trim()
Write-Host ''
Write-Host "上传完成：$sha -> origin/$branch"
Write-Host "仓库：https://github.com/flymachine2077/video-seek-mouse"
Write-Host "隐私政策：https://github.com/flymachine2077/video-seek-mouse/blob/$branch/PRIVACY.md"
