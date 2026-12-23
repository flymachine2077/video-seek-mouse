#Requires -Version 7.0
<#
简单上传当前项目到 GitHub。

方式一：先在 GitHub 新建一个空仓库（不要勾选 README / .gitignore / License），再运行：
  pwsh -File .\upload-to-github.ps1 -RepoUrl "https://github.com/<用户名>/<仓库名>.git"

方式二：设置 GitHub Token（需要能创建仓库的权限），自动创建仓库并上传：
  $env:GITHUB_TOKEN = "github_pat_xxx"
  pwsh -File .\upload-to-github.ps1

Token 只用于调用 GitHub API 创建仓库；git push 时如果弹出登录窗口，请完成 GitHub 登录。
#>
[CmdletBinding()]
param(
    [string]$RepoName = 'mouse-side-button-speed',
    [ValidateSet('public', 'private')]
    [string]$Visibility = 'public',
    [string]$RepoUrl = '',
    [string]$Token = $env:GITHUB_TOKEN,
    [string]$GitName = '',
    [string]$GitEmail = '',
    [string]$CommitMessage = 'Release 1.0'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$projectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $projectDir

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw '未找到 git，请先安装 Git for Windows。'
}
if (-not (Test-Path -LiteralPath (Join-Path $projectDir 'extension\manifest.json'))) {
    throw '当前目录不正确：没有找到 extension\manifest.json。'
}

function Invoke-Git {
    param([Parameter(Mandatory = $true)][string[]]$Arguments)
    & git @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "git $($Arguments -join ' ') 失败（退出码 $LASTEXITCODE）。"
    }
}

$owner = ''
if (-not $RepoUrl) {
    if (-not $Token) {
        throw @"
未提供仓库地址，也没有设置 GITHUB_TOKEN。

请先在 GitHub 创建一个空仓库（不要勾选 README、.gitignore 或 License），然后运行：
  pwsh -File .\upload-to-github.ps1 -RepoUrl "https://github.com/<用户名>/<仓库名>.git"

或者设置 GitHub Token 后直接运行本脚本，让它自动创建仓库：
  `$env:GITHUB_TOKEN = "github_pat_xxx"
  pwsh -File .\upload-to-github.ps1
"@
    }

    $headers = @{
        Authorization          = "Bearer $Token"
        Accept                 = 'application/vnd.github+json'
        'X-GitHub-Api-Version' = '2022-11-28'
        'User-Agent'           = 'mouse-side-button-speed-upload'
    }

    try {
        $me = Invoke-RestMethod -Uri 'https://api.github.com/user' -Headers $headers
    }
    catch {
        throw "GitHub Token 验证失败：$($_.Exception.Message)"
    }
    $owner = [string]$me.login

    $repoExists = $false
    try {
        Invoke-RestMethod -Uri "https://api.github.com/repos/$owner/$RepoName" -Headers $headers | Out-Null
        $repoExists = $true
    }
    catch {
        $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
        if ($status -ne 404) {
            throw "查询仓库失败：$($_.Exception.Message)"
        }
    }

    if (-not $repoExists) {
        $payload = @{
            name        = $RepoName
            private     = ($Visibility -eq 'private')
            description = 'Mouse side buttons control web video playback speed and seeking'
            auto_init   = $false
        } | ConvertTo-Json -Compress
        $body = [System.Text.Encoding]::UTF8.GetBytes($payload)
        try {
            Invoke-RestMethod -Method Post -Uri 'https://api.github.com/user/repos' -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $body | Out-Null
        }
        catch {
            throw "创建仓库失败（Token 需要 repo 或创建仓库权限）：$($_.Exception.Message)"
        }
        Write-Host "已在 GitHub 创建仓库：$owner/$RepoName"
    }

    $RepoUrl = "https://github.com/$owner/$RepoName.git"
    if (-not $GitName) { $GitName = if ($me.name) { [string]$me.name } else { $owner } }
    if (-not $GitEmail) { $GitEmail = "$($me.id)+$($me.login)@users.noreply.github.com" }
}

if (-not $owner) {
    if ($RepoUrl -match 'github\.com[:/](?<owner>[^/]+)/') {
        $owner = $Matches['owner']
    }
}

$name = ((& git config --get user.name 2>$null) | Out-String).Trim()
$email = ((& git config --get user.email 2>$null) | Out-String).Trim()
if (-not $name) {
    if (-not $GitName) {
        $GitName = if ($env:GIT_AUTHOR_NAME) { $env:GIT_AUTHOR_NAME } elseif ($owner) { $owner } else { Read-Host 'Git 提交用户名' }
    }
    Invoke-Git @('config', 'user.name', $GitName)
}
if (-not $email) {
    if (-not $GitEmail) {
        $GitEmail = if ($env:GIT_AUTHOR_EMAIL) { $env:GIT_AUTHOR_EMAIL } elseif ($owner) { "$owner@users.noreply.github.com" } else { Read-Host 'Git 提交邮箱' }
    }
    Invoke-Git @('config', 'user.email', $GitEmail)
}

if (-not (Test-Path -LiteralPath (Join-Path $projectDir '.git'))) {
    Invoke-Git @('init', '-b', 'main')
}

Invoke-Git @('add', '-A')
$staged = @(& git diff --cached --name-only)
if ($staged.Count -eq 0) {
    Write-Host '没有需要提交的改动。'
}
else {
    $forbidden = @($staged | Where-Object { $_ -match '^(dist|backup-|_tmp)/' })
    if ($forbidden.Count -gt 0) {
        throw "以下文件不应上传到源码仓库：`n$($forbidden -join "`n")"
    }
    Write-Host "准备提交 $($staged.Count) 个文件。"
    Invoke-Git @('commit', '-m', $CommitMessage)
}

Invoke-Git @('branch', '-M', 'main')

$remotes = @(& git remote)
if ($remotes -contains 'origin') {
    Invoke-Git @('remote', 'set-url', 'origin', $RepoUrl)
}
else {
    Invoke-Git @('remote', 'add', 'origin', $RepoUrl)
}

Write-Host '正在推送到 GitHub；如果弹出登录窗口，请完成 GitHub 登录。'
Invoke-Git @('push', '-u', 'origin', 'main')

$webUrl = $RepoUrl -replace '\.git$', ''
Write-Host "上传完成：$webUrl"
