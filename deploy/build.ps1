# BMC iNET-11A - Build Deployment Packages (PowerShell)
# Compiles Python source to .pyc bytecode for distribution
param([string]$Version = (Get-Date -Format "yyyyMMdd"))

$PROJ_DIR = Split-Path -Parent $PSScriptRoot
if (-not $PROJ_DIR) { $PROJ_DIR = "d:\Projects\iNET-11A\Core\BMC-iNET-11A" }
$BUILD_DIR = "$PROJ_DIR\deploy\build"

Write-Host "============================================"
Write-Host "  BMC iNET-11A - Build Packages v$Version"
Write-Host "============================================"

# Clean
if (Test-Path $BUILD_DIR) { Remove-Item -Recurse -Force $BUILD_DIR }

# TX dirs
New-Item -ItemType Directory -Force -Path `
    "$BUILD_DIR\tx\web\static",
    "$BUILD_DIR\tx\core\tx",
    "$BUILD_DIR\tx\systemd\system",
    "$BUILD_DIR\tx\tests" | Out-Null

# RX dirs
New-Item -ItemType Directory -Force -Path `
    "$BUILD_DIR\rx\web-rx\static",
    "$BUILD_DIR\rx\core\rx",
    "$BUILD_DIR\rx\systemd\system",
    "$BUILD_DIR\rx\tests" | Out-Null

# === Helper: Compile Python files to .pyc ===
function Compile-PythonDir {
    param([string]$Dir)

    # 1. Compile all .py files to .pyc in-place (same directory)
    $pyFiles = Get-ChildItem -Path $Dir -Filter "*.py" -Recurse -File
    foreach ($f in $pyFiles) {
        python -m py_compile $f.FullName 2>$null
        # Find the .pyc in __pycache__ and move it next to the .py
        $cachePath = Join-Path $f.DirectoryName "__pycache__"
        if (Test-Path $cachePath) {
            $pyc = Get-ChildItem -Path $cachePath -Filter "$($f.BaseName)*.pyc" | Select-Object -First 1
            if ($pyc) {
                $destPyc = Join-Path $f.DirectoryName "$($f.BaseName).pyc"
                Move-Item -Force $pyc.FullName $destPyc
            }
        }
        # Delete .py source
        Remove-Item -Force $f.FullName
    }

    # 2. Handle scripts without .py extension (core scripts with shebang)
    $scriptDirs = @("core\tx", "core\rx")
    foreach ($sd in $scriptDirs) {
        $sdPath = Join-Path $Dir $sd
        if (-not (Test-Path $sdPath)) { continue }
        $scripts = Get-ChildItem -Path $sdPath -File | Where-Object {
            $_.Extension -eq "" -and $_.Name -notmatch "\.(sh|conf|txt|md|pyc)$"
        }
        foreach ($s in $scripts) {
            # Check if it's a Python script (has python shebang or known name)
            $firstLine = Get-Content $s.FullName -First 1 -ErrorAction SilentlyContinue
            if ($firstLine -match "python") {
                $tempPy = "$($s.FullName).py"
                # Rename to .py for compilation
                Copy-Item $s.FullName $tempPy
                python -m py_compile $tempPy 2>$null
                $cachePath = Join-Path $s.DirectoryName "__pycache__"
                $compiledName = "$($s.Name).pyc"
                if (Test-Path $cachePath) {
                    $pyc = Get-ChildItem -Path $cachePath -Filter "$($s.Name)*.pyc" | Select-Object -First 1
                    if ($pyc) {
                        Move-Item -Force $pyc.FullName (Join-Path $s.DirectoryName $compiledName)
                    }
                }
                Remove-Item -Force $tempPy
                # Replace original with a thin shell wrapper
                $wrapperContent = "#!/bin/bash`nexec python3 `"`$(dirname `"`$0`")`/$compiledName`" `"`$@`""
                [System.IO.File]::WriteAllText($s.FullName, $wrapperContent)
            }
        }
    }

    # 3. Clean up __pycache__ directories
    Get-ChildItem -Path $Dir -Directory -Recurse -Filter "__pycache__" |
        Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
}

# === TX Package ===
Write-Host ""
Write-Host ">> Building TX package..." -ForegroundColor Yellow

Copy-Item -Recurse -Force "$PROJ_DIR\web\*" "$BUILD_DIR\tx\web\"
Copy-Item -Force "$PROJ_DIR\core\tx\*" "$BUILD_DIR\tx\core\tx\"

$TX_SVC = @("diode-web","diode-send","diode-config-tx","diode-tcp-tx","diode-udp-tx",
    "diode-bodycam-udp-tx1","diode-bodycam-udp-tx2","diode-syslog-tx",
    "diode-snmptrap-tx","diode-srt-tx","diode-arp","diode-qos")
foreach ($s in $TX_SVC) {
    $f = "$PROJ_DIR\systemd\system\$s.service"
    if (Test-Path $f) { Copy-Item -Force $f "$BUILD_DIR\tx\systemd\system\" }
}

# Tests
if (Test-Path "$PROJ_DIR\tests") {
    Copy-Item -Force "$PROJ_DIR\tests\*" "$BUILD_DIR\tx\tests\" -ErrorAction SilentlyContinue
}

Copy-Item -Force "$PROJ_DIR\deploy\install-tx.sh" "$BUILD_DIR\tx\"
Copy-Item -Force "$PROJ_DIR\deploy\update-tx.sh"  "$BUILD_DIR\tx\"
Copy-Item -Force "$PROJ_DIR\requirements.txt"      "$BUILD_DIR\tx\"

# Compile Python to bytecode
Compile-PythonDir "$BUILD_DIR\tx"

$txTar = "$BUILD_DIR\bmc-inet11a-tx-$Version.tar.gz"
tar czf $txTar -C "$BUILD_DIR\tx" .
$txSizeKB = [math]::Round((Get-Item $txTar).Length / 1KB)
Write-Host "   [OK] bmc-inet11a-tx-$Version.tar.gz ($txSizeKB KB)" -ForegroundColor Green

# === RX Package ===
Write-Host ""
Write-Host ">> Building RX package..." -ForegroundColor Yellow

Copy-Item -Recurse -Force "$PROJ_DIR\web-rx\*" "$BUILD_DIR\rx\web-rx\"
Copy-Item -Force "$PROJ_DIR\core\rx\*" "$BUILD_DIR\rx\core\rx\"

$RX_SVC = @("diode-web-rx","diode-receive","diode-push","diode-config-rx",
    "diode-tcp-rx","diode-udp-rx","diode-bodycam-udp-rx1","diode-bodycam-udp-rx2",
    "diode-syslog-rx","diode-snmptrap-rx")
foreach ($s in $RX_SVC) {
    $f = "$PROJ_DIR\systemd\system\$s.service"
    if (Test-Path $f) { Copy-Item -Force $f "$BUILD_DIR\rx\systemd\system\" }
}

# Tests
if (Test-Path "$PROJ_DIR\tests") {
    Copy-Item -Force "$PROJ_DIR\tests\*" "$BUILD_DIR\rx\tests\" -ErrorAction SilentlyContinue
}

Copy-Item -Force "$PROJ_DIR\deploy\install-rx.sh" "$BUILD_DIR\rx\"
Copy-Item -Force "$PROJ_DIR\deploy\update-rx.sh"  "$BUILD_DIR\rx\"
Copy-Item -Force "$PROJ_DIR\requirements.txt"      "$BUILD_DIR\rx\"

# Compile Python to bytecode
Compile-PythonDir "$BUILD_DIR\rx"

$rxTar = "$BUILD_DIR\bmc-inet11a-rx-$Version.tar.gz"
tar czf $rxTar -C "$BUILD_DIR\rx" .
$rxSizeKB = [math]::Round((Get-Item $rxTar).Length / 1KB)
Write-Host "   [OK] bmc-inet11a-rx-$Version.tar.gz ($rxSizeKB KB)" -ForegroundColor Green

Write-Host ""
Write-Host "============================================"
Write-Host "  Output: $BUILD_DIR\"
Write-Host "  - bmc-inet11a-tx-$Version.tar.gz ($txSizeKB KB)"
Write-Host "  - bmc-inet11a-rx-$Version.tar.gz ($rxSizeKB KB)"
Write-Host "  NOTE: Python compiled to .pyc bytecode"
Write-Host "============================================"
Write-Host ""
Write-Host "Deploy fresh:"
Write-Host "  TX: tar xzf bmc-inet11a-tx-$Version.tar.gz && sudo ./install-tx.sh"
Write-Host "  RX: tar xzf bmc-inet11a-rx-$Version.tar.gz && sudo ./install-rx.sh"
Write-Host ""
Write-Host "Update:"
Write-Host "  TX: tar xzf bmc-inet11a-tx-$Version.tar.gz && sudo ./update-tx.sh"
Write-Host "  RX: tar xzf bmc-inet11a-rx-$Version.tar.gz && sudo ./update-rx.sh"
