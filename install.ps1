# ─────────────────────────────────────────────────────────────
#  HexForge — Windows Installer Builder
#  Run in PowerShell as Administrator:
#    Set-ExecutionPolicy Bypass -Scope Process; .\install.ps1
# ─────────────────────────────────────────────────────────────

$ErrorActionPreference = "Stop"
$REPO = "sahachamod/Hexforge"
$APP_NAME = "HexForge"

function Write-Banner {
    Write-Host ""
    Write-Host "    ██╗  ██╗███████╗██╗  ██╗███████╗ ██████╗ ██████╗  ██████╗ ███████╗" -ForegroundColor Cyan
    Write-Host "    ██║  ██║██╔════╝╚██╗██╔╝██╔════╝██╔═══██╗██╔══██╗██╔════╝ ██╔════╝" -ForegroundColor Cyan
    Write-Host "    ███████║█████╗   ╚███╔╝ █████╗  ██║   ██║██████╔╝██║  ███╗█████╗  " -ForegroundColor Cyan
    Write-Host "    ██╔══██║██╔══╝   ██╔██╗ ██╔══╝  ██║   ██║██╔══██╗██║   ██║██╔══╝  " -ForegroundColor Cyan
    Write-Host "    ██║  ██║███████╗██╔╝ ██╗██║     ╚██████╔╝██║  ██║╚██████╔╝███████╗" -ForegroundColor Cyan
    Write-Host "    ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═╝      ╚═════╝ ╚═╝  ╚═╝ ╚═════╝ ╚══════╝" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "    Web Application Penetration Testing Suite" -ForegroundColor Magenta
    Write-Host "    ─────────────────────────────────────────" -ForegroundColor Magenta
    Write-Host ""
}

function Write-Step { param($msg) Write-Host "[→] $msg" -ForegroundColor Cyan }
function Write-Ok   { param($msg) Write-Host "[✓] $msg" -ForegroundColor Green }
function Write-Warn { param($msg) Write-Host "[!] $msg" -ForegroundColor Yellow }
function Write-Err  { param($msg) Write-Host "[✗] $msg" -ForegroundColor Red }

function Test-Command { param($cmd) return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

function Install-Dependencies {
    # Check Node.js
    if (-not (Test-Command "node")) {
        Write-Step "Node.js not found. Installing via winget..."
        if (Test-Command "winget") {
            winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
            $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("PATH", "User")
        } else {
            Write-Err "Please install Node.js 20+ from https://nodejs.org"
            exit 1
        }
    }

    $nodeVer = (node -v) -replace 'v', '' -split '\.' | Select-Object -First 1
    if ([int]$nodeVer -lt 20) {
        Write-Err "Node.js $nodeVer found, but 20+ required. Please update: https://nodejs.org"
        exit 1
    }
    Write-Ok "Node.js $(node -v)"

    # Check Git
    if (-not (Test-Command "git")) {
        Write-Step "Git not found. Installing via winget..."
        if (Test-Command "winget") {
            winget install Git.Git --accept-package-agreements --accept-source-agreements
            $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("PATH", "User")
        } else {
            Write-Err "Please install Git from https://git-scm.com"
            exit 1
        }
    }
    Write-Ok "Git $(git --version)"
}

function Build-Installer {
    $tmpDir = Join-Path $env:TEMP "hexforge-build-$(Get-Random)"
    New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null

    Write-Step "Cloning HexForge..."
    git clone --depth 1 "https://github.com/$REPO.git" "$tmpDir\hexforge" 2>&1 | Select-Object -Last 2

    Set-Location "$tmpDir\hexforge"

    Write-Step "Installing dependencies..."
    npm install 2>&1 | Select-Object -Last 5

    Write-Step "Building application..."
    npm run build 2>&1 | Select-Object -Last 5

    Write-Step "Packaging Windows installer (NSIS)..."
    npm run package:win 2>&1 | Select-Object -Last 10

    # Find the generated installer
    $installer = Get-ChildItem -Path "dist" -Filter "*.exe" -Recurse | Select-Object -First 1

    if ($installer) {
        $dest = Join-Path ([Environment]::GetFolderPath("Desktop")) $installer.Name
        Copy-Item $installer.FullName $dest
        Write-Ok "Installer saved to Desktop: $($installer.Name)"

        Write-Host ""
        $runNow = Read-Host "Run the installer now? (Y/n)"
        if ($runNow -ne 'n' -and $runNow -ne 'N') {
            Start-Process $dest
        }
    } else {
        Write-Warn "No .exe installer found in dist/. Checking for other outputs..."
        $outputs = Get-ChildItem -Path "dist" -Recurse -File | Select-Object -First 10
        foreach ($f in $outputs) {
            Write-Host "  Found: $($f.FullName)" -ForegroundColor Gray
        }
    }

    # Cleanup
    Set-Location $env:USERPROFILE
    Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue
}

function Install-Portable {
    Write-Step "Creating portable installation..."

    $installDir = "$env:LOCALAPPDATA\HexForge"

    if (Test-Path $installDir) {
        Write-Warn "Existing installation found at $installDir"
        $overwrite = Read-Host "Overwrite? (Y/n)"
        if ($overwrite -eq 'n' -or $overwrite -eq 'N') { exit 0 }
        Remove-Item -Recurse -Force $installDir
    }

    git clone --depth 1 "https://github.com/$REPO.git" $installDir 2>&1 | Select-Object -Last 2

    Set-Location $installDir
    npm install 2>&1 | Select-Object -Last 5
    npm run build 2>&1 | Select-Object -Last 5

    # Create launcher batch file
    $launcherPath = "$installDir\HexForge.bat"
    @"
@echo off
cd /d "$installDir"
npx electron out\main\index.js %*
"@ | Out-File -FilePath $launcherPath -Encoding ASCII

    # Create Start Menu shortcut
    $shell = New-Object -ComObject WScript.Shell
    $startMenu = [Environment]::GetFolderPath("StartMenu")
    $shortcut = $shell.CreateShortcut("$startMenu\Programs\HexForge.lnk")
    $shortcut.TargetPath = $launcherPath
    $shortcut.WorkingDirectory = $installDir
    $shortcut.Description = "Web Application Penetration Testing Suite"
    $shortcut.Save()

    # Create Desktop shortcut
    $desktop = [Environment]::GetFolderPath("Desktop")
    $shortcut = $shell.CreateShortcut("$desktop\HexForge.lnk")
    $shortcut.TargetPath = $launcherPath
    $shortcut.WorkingDirectory = $installDir
    $shortcut.Description = "Web Application Penetration Testing Suite"
    $shortcut.Save()

    Write-Ok "Portable installation complete"
    Write-Ok "Shortcuts created on Desktop and Start Menu"
}

function Show-Success {
    Write-Host ""
    Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Green
    Write-Host "  HexForge installed successfully!" -ForegroundColor Green
    Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Green
    Write-Host ""
    Write-Host "  Note: Active scanning sends payloads to targets." -ForegroundColor Yellow
    Write-Host "  Only test systems you are authorized to test." -ForegroundColor Yellow
    Write-Host ""
}

# ─── Main ───────────────────────────────────────────────────

Write-Banner

Write-Host "  Choose installation method:" -ForegroundColor White
Write-Host ""
Write-Host "  [1] Build NSIS installer (.exe)" -ForegroundColor White
Write-Host "  [2] Portable install (no admin needed)" -ForegroundColor White
Write-Host "  [3] Exit" -ForegroundColor White
Write-Host ""
$choice = Read-Host "  Select (1/2/3)"

switch ($choice) {
    "1" {
        Install-Dependencies
        Build-Installer
        Show-Success
    }
    "2" {
        Install-Dependencies
        Install-Portable
        Show-Success
    }
    default {
        Write-Host "Exiting." -ForegroundColor Gray
        exit 0
    }
}
