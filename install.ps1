<#
.SYNOPSIS
  ShowMe 설치 스크립트 (Windows 포팅판). install.sh 의 PowerShell 버전.

.DESCRIPTION
  Bun 의존성 설치 + UI 빌드 후, Claude 설정에 /showme 훅과 스킬을 등록한다.
  기존 settings.json 에 hooks 가 있으면 덮어쓰지 않고 추가용 스니펫만 안내한다(안전).

.PARAMETER DryRun
  실제 변경 없이 수행할 작업만 출력한다.
#>
[CmdletBinding()]
param([switch]$DryRun)

$ErrorActionPreference = "Stop"

$ScriptDir    = $PSScriptRoot
# bun 은 슬래시 경로를 쓰므로 백슬래시를 슬래시로 바꾼다
$ServerPath   = ($ScriptDir -replace '\\', '/') + "/server/index.ts"
$ClaudeDir    = Join-Path $HOME ".claude"
$SettingsFile = Join-Path $ClaudeDir "settings.json"

function Invoke-Step {
  param([Parameter(Mandatory)][scriptblock]$Action, [Parameter(Mandatory)][string]$Describe)
  if ($DryRun) { Write-Host "[dry-run] $Describe" } else { & $Action }
}

Write-Host "Installing ShowMe (Windows)..."

# Bun 필수 확인
if (-not (Get-Command bun -ErrorAction SilentlyContinue)) {
  Write-Error "Bun 이 필요합니다. https://bun.sh 에서 설치하세요."
  exit 1
}

# 의존성 설치 + UI 빌드
Push-Location $ScriptDir
try {
  Invoke-Step -Describe "bun install" -Action {
    bun install
    if ($LASTEXITCODE -ne 0) { throw "bun install 실패 (exit $LASTEXITCODE)" }
  }
  Invoke-Step -Describe "bun run build" -Action {
    bun run build
    if ($LASTEXITCODE -ne 0) { throw "bun run build 실패 (exit $LASTEXITCODE)" }
  }
} finally { Pop-Location }

# ShowMe 훅 스니펫 (settings.json 에 넣을 내용)
$hookSnippet = @"
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Skill",
        "hooks": [
          {
            "type": "command",
            "command": "bun run $ServerPath",
            "timeout": 300000
          }
        ]
      }
    ]
  }
}
"@

# Claude 설정 디렉토리 보장
Invoke-Step -Describe "ensure '$ClaudeDir'" -Action { New-Item -ItemType Directory -Force -Path $ClaudeDir | Out-Null }

# settings.json 처리: 기존 hooks 는 절대 덮어쓰지 않고 안내만 한다
if (Test-Path $SettingsFile) {
  $content = Get-Content -Raw $SettingsFile
  if ($content -match '"hooks"') {
    Write-Host "Note: 기존 settings.json 에 hooks 가 이미 있습니다. 아래 ShowMe 훅을 수동으로 추가하세요:"
  } else {
    Write-Warning "settings.json 에 hooks 키가 없습니다. 자동 수정하지 않으니 아래 내용을 수동 병합하세요:"
  }
  Write-Host $hookSnippet
} else {
  Invoke-Step -Describe "create '$SettingsFile' with ShowMe hook" -Action {
    Set-Content -Path $SettingsFile -Value $hookSnippet -Encoding UTF8
  }
  Write-Host "ShowMe 훅이 포함된 settings.json 을 생성했습니다."
}

# /showme 스킬 설치 (SKILL.md 복사 + 서버 절대경로 치환)
$skillsDir = Join-Path $ClaudeDir "skills\showme"
Invoke-Step -Describe "mkdir '$skillsDir'" -Action { New-Item -ItemType Directory -Force -Path $skillsDir | Out-Null }

$srcSkill = Join-Path $ScriptDir "skills\showme.md"
$dstSkill = Join-Path $skillsDir "SKILL.md"
Invoke-Step -Describe "copy skill + rewrite server path -> '$dstSkill'" -Action {
  $skillText = Get-Content -Raw $srcSkill
  # sed "s|bun run .*/server/index.ts|...|g" 대응
  $skillText = $skillText -replace 'bun run .*?/server/index\.ts', "bun run $ServerPath"
  Set-Content -Path $dstSkill -Value $skillText -Encoding UTF8
}

Write-Host "Installed /showme skill to $dstSkill"
Write-Host ""
Write-Host "ShowMe installed successfully! Claude Code 에서 /showme 를 입력해 사용하세요."
