#!/bin/bash
# ============================================================================
# BMC iNET-11A — RX Update Script
# ============================================================================
set -e

DEST="/home/bmc/core/data-diode"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKUP_SUFFIX="$(date +%Y%m%d_%H%M%S)"

echo "============================================"
echo "  BMC iNET-11A — RX Update"
echo "============================================"

# 1. Dừng services
echo ">> Dừng services..."
systemctl stop diode-web-rx diode-receive diode-push diode-config-rx 2>/dev/null || true

# 2. Backup
echo ">> Backup code cũ..."
if [ -d "$DEST/web-rx" ]; then
    cp -r "$DEST/web-rx" "$DEST/web-rx.bak.${BACKUP_SUFFIX}"
fi

# 3. Copy code mới
echo ">> Copy code mới..."
cp -r "$SCRIPT_DIR/web-rx/"* "$DEST/web-rx/"
cp "$SCRIPT_DIR/core/rx/"* "$DEST/bin/" 2>/dev/null || true
chmod +x "$DEST/bin/"*

# 4. Update systemd (nếu có thay đổi)
echo ">> Update systemd services..."
for svc in "$SCRIPT_DIR/systemd/system/"diode-*; do
    if [ -f "$svc" ]; then
        cp "$svc" /etc/systemd/system/
    fi
done
systemctl daemon-reload

# 5. Restart services
echo ">> Khởi động lại services..."
systemctl start diode-web-rx diode-receive diode-push diode-config-rx

# 6. Quyền sở hữu
chown -R bmc:bmc /home/bmc/

echo ""
echo "============================================"
echo "  ✅ RX Update hoàn tất!"
echo "  Backup: $DEST/web-rx.bak.${BACKUP_SUFFIX}"
echo "============================================"
