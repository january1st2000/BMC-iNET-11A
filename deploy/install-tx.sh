#!/bin/bash
# ============================================================================
# BMC iNET-11A — TX (Transmitter) Install Script
# ============================================================================
set -e

INSTALL_DIR="/home/bmc/core/data-diode"
FTP_ROOT="/home/bmc/ftp_root"
DB_DIR="/home/bmc/core/data-diode/web"
INTERFACE="enp1s0"
TX_IP="10.10.2.2"
RX_IP="10.10.2.3"
MTU="9194"

echo "============================================"
echo "  BMC iNET-11A — TX Fresh Install"
echo "============================================"

# 1. Nhập MAC RX
read -p "Nhập MAC address của RX (enp1s0): " RX_MAC
if [ -z "$RX_MAC" ]; then
    echo "❌ MAC address không được để trống!"
    exit 1
fi
echo "✅ RX MAC: $RX_MAC"

# 2. Tạo user bmc
if ! id "bmc" &>/dev/null; then
    echo ">> Tạo user bmc..."
    useradd -m -s /bin/bash bmc
    echo "bmc:bmc" | chpasswd
fi

# 3. Cài phần mềm hệ thống
echo ">> Cài đặt phần mềm..."
apt-get update -qq
apt-get install -y -qq python3 python3-pip python3-venv \
    vsftpd openssh-server socat net-tools

# 4. Cài Python dependencies
echo ">> Cài Python packages..."
pip3 install --break-system-packages flask bcrypt passlib gunicorn 2>/dev/null || \
pip3 install flask bcrypt passlib gunicorn

# 5. Tạo thư mục
echo ">> Tạo thư mục..."
mkdir -p "$INSTALL_DIR/web/static"
mkdir -p "$INSTALL_DIR/core/tx"
mkdir -p "$INSTALL_DIR/bin"
mkdir -p "$INSTALL_DIR/tests"
mkdir -p "$FTP_ROOT"
mkdir -p /home/bmc/diode_config

# 6. Copy code
echo ">> Copy code..."
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# Web TX
cp -r "$SCRIPT_DIR/web/"* "$INSTALL_DIR/web/"

# Core TX scripts
cp "$SCRIPT_DIR/core/tx/"* "$INSTALL_DIR/bin/"
cp "$SCRIPT_DIR/core/tx/"* "$INSTALL_DIR/core/tx/" 2>/dev/null || true
chmod +x "$INSTALL_DIR/bin/"*
chmod +x "$INSTALL_DIR/core/tx/"* 2>/dev/null || true

# Tests
cp "$SCRIPT_DIR/tests/"* "$INSTALL_DIR/tests/" 2>/dev/null || true
chmod +x "$INSTALL_DIR/tests/"* 2>/dev/null || true

# Config file
if [ ! -f "/home/bmc/diode_config/diode_config.json" ]; then
    echo '{}' > /home/bmc/diode_config/diode_config.json
fi

# 7. Cấu hình mạng: IP tĩnh + Jumbo Frame
echo ">> Cấu hình mạng enp1s0..."
cat > /etc/netplan/99-diode-internal.yaml <<EOF
network:
  version: 2
  ethernets:
    ${INTERFACE}:
      addresses:
        - ${TX_IP}/24
      mtu: ${MTU}
EOF
netplan apply 2>/dev/null || true

# 8. Set static ARP
echo ">> Cấu hình Static ARP..."
cat > /etc/systemd/system/diode-arp.service <<EOF
[Unit]
Description=Set static ARP for Data Diode RX
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/sbin/ip neigh replace ${RX_IP} lladdr ${RX_MAC} dev ${INTERFACE} nud permanent
RemainAfterExit=yes

[Install]
WantedBy=multi-user.target
EOF

# 9. Copy systemd service files
echo ">> Cài đặt systemd services..."
TX_SERVICES=(
    "diode-web.service"
    "diode-send.service"
    "diode-config-tx.service"
    "diode-tcp-tx.service"
    "diode-udp-tx.service"
    "diode-bodycam-udp-tx1.service"
    "diode-bodycam-udp-tx2.service"
    "diode-syslog-tx.service"
    "diode-snmptrap-tx.service"
    "diode-srt-tx.service"
    "diode-qos.service"
)

for svc in "${TX_SERVICES[@]}"; do
    if [ -f "$SCRIPT_DIR/systemd/system/$svc" ]; then
        cp "$SCRIPT_DIR/systemd/system/$svc" /etc/systemd/system/
    fi
done

# 10. Reload + enable + start
echo ">> Khởi động services..."
systemctl daemon-reload

systemctl enable --now diode-arp.service
systemctl enable --now diode-web.service
systemctl enable --now diode-send.service
systemctl enable --now diode-config-tx.service
systemctl enable --now diode-tcp-tx.service
systemctl enable --now diode-udp-tx.service
systemctl enable --now diode-bodycam-udp-tx1.service
systemctl enable --now diode-bodycam-udp-tx2.service
systemctl enable --now diode-syslog-tx.service
systemctl enable --now diode-snmptrap-tx.service
systemctl enable --now diode-srt-tx.service

# 11. Khởi tạo database
echo ">> Khởi tạo database..."
cd "$INSTALL_DIR/web"
python3 -c "import sys; sys.path.insert(0,'.'); from db import init_db; init_db()" 2>/dev/null || true

# 12. Cấu hình vsftpd
echo ">> Cấu hình FTP server..."
if [ -f /etc/vsftpd.conf ]; then
    cp /etc/vsftpd.conf /etc/vsftpd.conf.bak
fi
cat > /etc/vsftpd.conf <<'VSFTPD'
listen=YES
anonymous_enable=NO
local_enable=YES
write_enable=YES
local_umask=022
chroot_local_user=YES
allow_writeable_chroot=YES
pasv_enable=YES
pasv_min_port=10090
pasv_max_port=10100
VSFTPD
systemctl restart vsftpd

# 13. Cấu hình UFW Firewall (base rules)
echo ">> Cấu hình Firewall..."
apt-get install -y -qq ufw 2>/dev/null || true
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 5000/tcp comment 'Web Management'
ufw --force enable
echo "✅ UFW enabled: deny all incoming, allow SSH(22) + Web(5000)"

echo ""
echo "============================================"
echo "  ✅ TX Install hoàn tất!"
echo "============================================"
echo "  Web:  http://<TX_MANAGEMENT_IP>:5000"
echo "  User: admin / admin"
echo "  Internal IP: ${TX_IP} (MTU ${MTU})"
echo "  ARP: ${RX_IP} → ${RX_MAC}"
echo "  Firewall: UFW enabled (22, 5000)"
echo "============================================"
