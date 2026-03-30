#!/bin/bash
# ============================================================================
# BMC iNET-11A — Build Deployment Packages
# Chạy script này trên máy dev để tạo gói deploy TX và RX
# ============================================================================
set -e

PROJ_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BUILD_DIR="$PROJ_DIR/deploy/build"
VERSION="${1:-$(date +%Y%m%d)}"

echo "============================================"
echo "  BMC iNET-11A — Build Packages v${VERSION}"
echo "============================================"

cd "$PROJ_DIR"

# Clean build dir
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/tx" "$BUILD_DIR/rx"

# ─── TX Package ───
echo ">> Đóng gói TX..."
mkdir -p "$BUILD_DIR/tx/web/static" \
         "$BUILD_DIR/tx/core/tx" \
         "$BUILD_DIR/tx/systemd/system" \
         "$BUILD_DIR/tx/tests"

# Web app
cp -r web/* "$BUILD_DIR/tx/web/"

# Core scripts
cp -r core/tx/* "$BUILD_DIR/tx/core/tx/"

# Systemd services (TX only)
for f in diode-web.service diode-send.service diode-config-tx.service \
         diode-tcp-tx.service diode-udp-tx.service \
         diode-bodycam-udp-tx1.service diode-bodycam-udp-tx2.service \
         diode-syslog-tx.service diode-snmptrap-tx.service \
         diode-srt-tx.service diode-arp.service diode-qos.service; do
    cp "systemd/system/$f" "$BUILD_DIR/tx/systemd/system/" 2>/dev/null || true
done

# Tests
cp tests/* "$BUILD_DIR/tx/tests/" 2>/dev/null || true

# Scripts + requirements
cp deploy/install-tx.sh "$BUILD_DIR/tx/"
cp deploy/update-tx.sh "$BUILD_DIR/tx/"
cp requirements.txt "$BUILD_DIR/tx/"

# Đóng gói
cd "$BUILD_DIR"
tar czf "bmc-inet11a-tx-${VERSION}.tar.gz" -C tx .
echo "   ✅ bmc-inet11a-tx-${VERSION}.tar.gz"

# ─── RX Package ───
echo ">> Đóng gói RX..."
mkdir -p "$BUILD_DIR/rx/web-rx/static" \
         "$BUILD_DIR/rx/core/rx" \
         "$BUILD_DIR/rx/systemd/system" \
         "$BUILD_DIR/rx/tests"

# Code
cp -r "$PROJ_DIR/web-rx/"* "$BUILD_DIR/rx/web-rx/"
cp -r "$PROJ_DIR/core/rx/"* "$BUILD_DIR/rx/core/rx/"

# Systemd services (RX only)
for f in diode-web-rx.service diode-receive.service diode-push.service \
         diode-config-rx.service diode-tcp-rx.service diode-udp-rx.service \
         diode-bodycam-udp-rx1.service diode-bodycam-udp-rx2.service \
         diode-syslog-rx.service diode-snmptrap-rx.service; do
    cp "$PROJ_DIR/systemd/system/$f" "$BUILD_DIR/rx/systemd/system/" 2>/dev/null || true
done

# Tests
cp "$PROJ_DIR/tests/"* "$BUILD_DIR/rx/tests/" 2>/dev/null || true

# Scripts + requirements
cp "$PROJ_DIR/deploy/install-rx.sh" "$BUILD_DIR/rx/"
cp "$PROJ_DIR/deploy/update-rx.sh" "$BUILD_DIR/rx/"
cp "$PROJ_DIR/requirements.txt" "$BUILD_DIR/rx/"

# Đóng gói
tar czf "bmc-inet11a-rx-${VERSION}.tar.gz" -C rx .
echo "   ✅ bmc-inet11a-rx-${VERSION}.tar.gz"

echo ""
echo "============================================"
echo "  Packages created in: $BUILD_DIR/"
echo "  - bmc-inet11a-tx-${VERSION}.tar.gz"
echo "  - bmc-inet11a-rx-${VERSION}.tar.gz"
echo "============================================"
echo ""
echo "Deploy:"
echo "  TX: tar xzf bmc-inet11a-tx-${VERSION}.tar.gz && sudo ./install-tx.sh"
echo "  RX: tar xzf bmc-inet11a-rx-${VERSION}.tar.gz && sudo ./install-rx.sh"
echo ""
echo "Update:"
echo "  TX: tar xzf bmc-inet11a-tx-${VERSION}.tar.gz && sudo ./update-tx.sh"
echo "  RX: tar xzf bmc-inet11a-rx-${VERSION}.tar.gz && sudo ./update-rx.sh"
