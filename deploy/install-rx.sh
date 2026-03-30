#!/bin/bash
# ============================================================================
# BMC iNET-11A — RX (Receiver) Install Script
# ============================================================================
set -e

INSTALL_DIR="/home/bmc/core/data-diode"
DATA_DIR="/home/bmc/data"
DB_DIR="/home/bmc/core/data-diode/web-rx"
DIODE_IFACE="enp2s0"
LAN_IFACE="enp1s0"
RX_IP="10.10.2.3"
MTU="9194"

echo "============================================"
echo "  BMC iNET-11A — RX Fresh Install"
echo "============================================"

# 1. Tạo user bmc
if ! id "bmc" &>/dev/null; then
    echo ">> Tạo user bmc..."
    useradd -m -s /bin/bash bmc
    echo "bmc:bmc" | chpasswd
fi

# 2. Cài phần mềm hệ thống
echo ">> Cài đặt phần mềm..."
apt-get update -qq
apt-get install -y -qq python3 python3-pip python3-venv socat

# 3. Cài Python dependencies
echo ">> Cài Python packages..."
pip3 install --break-system-packages flask bcrypt passlib gunicorn 2>/dev/null || \
pip3 install flask bcrypt passlib gunicorn

# 4. Tạo thư mục
echo ">> Tạo thư mục..."
mkdir -p "$INSTALL_DIR/web-rx/static"
mkdir -p "$INSTALL_DIR/bin"
mkdir -p "$INSTALL_DIR/tests"
mkdir -p "$DATA_DIR"
mkdir -p /home/bmc/diode_config

# 5. Copy code
echo ">> Copy code..."
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# Web RX
cp -r "$SCRIPT_DIR/web-rx/"* "$INSTALL_DIR/web-rx/"

# Core RX scripts
cp "$SCRIPT_DIR/core/rx/"* "$INSTALL_DIR/bin/"
chmod +x "$INSTALL_DIR/bin/"*

# Tests
cp "$SCRIPT_DIR/tests/"* "$INSTALL_DIR/tests/" 2>/dev/null || true
chmod +x "$INSTALL_DIR/tests/"* 2>/dev/null || true

# Config file
if [ ! -f "/home/bmc/diode_config/diode_config.json" ]; then
    echo '{}' > /home/bmc/diode_config/diode_config.json
fi

# 6. Cấu hình mạng: IP tĩnh + Jumbo Frame (diode link)
echo ">> Cấu hình mạng..."
# enp1s0 (diode side): IP tĩnh + Jumbo Frame 9194
cat > /etc/netplan/99-diode-internal.yaml <<EOF
network:
  version: 2
  ethernets:
    ${DIODE_IFACE}:
      addresses:
        - ${RX_IP}/24
      mtu: ${MTU}
EOF
# Xóa file cũ nếu có (tránh xung đột)
rm -f /etc/netplan/98-lan-jumbo.yaml
netplan apply 2>/dev/null || true

# 7. Copy systemd service files
echo ">> Cài đặt systemd services..."
RX_SERVICES=(
    "diode-web-rx.service"
    "diode-receive.service"
    "diode-push.service"
    "diode-config-rx.service"
    "diode-tcp-rx.service"
    "diode-udp-rx.service"
    "diode-bodycam-udp-rx1.service"
    "diode-bodycam-udp-rx2.service"
    "diode-syslog-rx.service"
    "diode-snmptrap-rx.service"
)

for svc in "${RX_SERVICES[@]}"; do
    if [ -f "$SCRIPT_DIR/systemd/system/$svc" ]; then
        cp "$SCRIPT_DIR/systemd/system/$svc" /etc/systemd/system/
    fi
done

# 8. Reload + enable + start
echo ">> Khởi động services..."
systemctl daemon-reload

for svc in "${RX_SERVICES[@]}"; do
    systemctl enable --now "$svc" 2>/dev/null || true
done

# 9. Khởi tạo database
echo ">> Khởi tạo database..."
cd "$INSTALL_DIR/web-rx"
python3 -c "from db import init_db; init_db()" 2>/dev/null || true

# 10. Quyền sở hữu
chown -R bmc:bmc /home/bmc/

# 11. Cấu hình UFW Firewall (base rules)
echo ">> Cấu hình Firewall..."
apt-get install -y -qq ufw 2>/dev/null || true
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 5000/tcp comment 'Web Management'
ufw allow in on ${DIODE_IFACE} to any port 9009 proto udp comment 'Diode File Transfer'
ufw --force enable
echo "✅ UFW enabled: deny all incoming, allow SSH(22) + Web(5000) + Diode(9009)"

echo ""
echo "============================================"
echo "  ✅ RX Install hoàn tất!"
echo "============================================"
echo "  Web:  http://<RX_MANAGEMENT_IP>:5000"
echo "  User: admin / admin"
echo "  Diode: ${DIODE_IFACE} → ${RX_IP} (MTU ${MTU})"
echo "  Firewall: UFW enabled (22, 5000, 9009)"
echo "============================================"
