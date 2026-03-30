# BMC iNET-11A — Hướng dẫn Đóng gói & Deploy

## 1. Kiến trúc hệ thống

```
Repo BMC-iNET-11A/
├── core/
│   ├── tx/                     # Python scripts cho TX
│   │   ├── inet_send           # File transfer sender
│   │   ├── inet_config_send    # Config sync sender
│   │   └── inet_tcp_tx         # TCP forwarder TX
│   └── rx/                     # Python scripts cho RX
│       ├── inet_receive        # File receiver
│       ├── inet_push           # File push to destination
│       ├── inet_config_receive # Config sync + service manager
│       └── inet_tcp_rx         # TCP forwarder RX
├── web/                        # Flask web app TX
│   ├── app.py                  # API endpoints
│   ├── db.py                   # Database
│   ├── services.py             # Service management
│   └── static/                 # Frontend (HTML/JS/CSS)
├── web-rx/                     # Flask web app RX
│   ├── app.py
│   ├── db.py
│   └── static/
├── systemd/system/             # Tất cả systemd service files
│   ├── diode-arp.service       # Static ARP (TX only)
│   ├── diode-web.service       # Web TX
│   ├── diode-send.service      # File sender
│   ├── diode-config-tx.service # Config sender
│   ├── diode-tcp-tx.service    # TCP TX (socat)
│   ├── diode-udp-tx.service    # UDP TX (socat)
│   ├── diode-bodycam-udp-tx1/tx2.service  # Video TX
│   ├── diode-syslog-tx.service # SysLog TX (socat)
│   ├── diode-snmptrap-tx.service # SNMP TX (socat)
│   ├── diode-srt-tx.service    # SRT TX
│   ├── diode-web-rx.service    # Web RX
│   ├── diode-receive.service   # File receiver
│   ├── diode-push.service      # File push
│   ├── diode-config-rx.service # Config receiver
│   ├── diode-tcp-rx.service    # TCP RX (socat)
│   ├── diode-udp-rx.service    # UDP RX (socat)
│   ├── diode-bodycam-udp-rx1/rx2.service  # Video RX
│   ├── diode-syslog-rx.service # SysLog RX (socat)
│   └── diode-snmptrap-rx.service # SNMP RX (socat)
├── etc/                        # Config templates
└── requirements.txt            # Python dependencies
```

---

## 2. Thông số mạng nội bộ

| Thông số | TX | RX |
|----------|----|----|
| Interface | `enp1s0` | `enp1s0` |
| IP nội bộ | `10.10.2.2` | `10.10.2.3` |
| MTU (Jumbo Frame) | `9000` | `9000` |
| Static ARP | Cần set MAC RX | Không cần |

---

## 3. Phần mềm hệ thống cần cài (apt)

| Gói | TX | RX | Mục đích |
|-----|:--:|:--:|----------|
| `python3` `python3-pip` | ✅ | ✅ | Python runtime |
| `vsftpd` | ✅ | ❌ | FTP server |
| `openssh-server` | ✅ | ❌ | SFTP server |
| `socat` | ✅ | ✅ | TCP/UDP/Video/SysLog/SNMP relay |
| `samba` | ❌ | ✅ | SMB share (nếu cần) |
| `net-tools` | ✅ | ❌ | ARP command |

**Python packages** (từ `requirements.txt`):
- Flask, bcrypt, passlib, gunicorn

---

## 4. Deploy lần đầu (Fresh Install)

### 4.1 Đóng gói

Trên máy dev, chạy script đóng gói:

```bash
# Tạo gói TX
tar czf bmc-inet11a-tx.tar.gz \
    install-tx.sh \
    core/tx/ \
    web/ \
    systemd/system/diode-*tx*.service \
    systemd/system/diode-arp.service \
    systemd/system/diode-web.service \
    systemd/system/diode-send.service \
    systemd/system/diode-config-tx.service \
    etc/ requirements.txt

# Tạo gói RX
tar czf bmc-inet11a-rx.tar.gz \
    install-rx.sh \
    core/rx/ \
    web-rx/ \
    systemd/system/diode-*rx*.service \
    systemd/system/diode-receive.service \
    systemd/system/diode-push.service \
    etc/ requirements.txt
```

### 4.2 Cài đặt trên TX

```bash
tar xzf bmc-inet11a-tx.tar.gz
sudo ./install-tx.sh
# Script sẽ hỏi: MAC address của RX → nhập vào
```

**`install-tx.sh` thực hiện:**
1. Tạo user `bmc` (nếu chưa có)
2. `apt install python3-pip vsftpd openssh-server socat net-tools`
3. `pip install -r requirements.txt`
4. Copy code → `/home/bmc/core/data-diode/`
5. Cấu hình `enp1s0`: IP `10.10.2.2`, MTU `9000`
6. Set static ARP: `10.10.2.3 ↔ <MAC_RX>` (nhập khi chạy)
7. Copy + enable systemd services
8. Tạo thư mục FTP: `/home/bmc/ftp_root`
9. Khởi tạo SQLite database
10. Start all services

### 4.3 Cài đặt trên RX

```bash
tar xzf bmc-inet11a-rx.tar.gz
sudo ./install-rx.sh
```

**`install-rx.sh` thực hiện:**
1. Tạo user `bmc`
2. `apt install python3-pip socat`
3. `pip install -r requirements.txt`
4. Copy code → `/home/bmc/core/data-diode/`
5. Cấu hình `enp1s0`: IP `10.10.2.3`, MTU `9000`
6. Copy + enable systemd services
7. Tạo thư mục data: `/home/bmc/data`
8. Khởi tạo SQLite database
9. Start all services

---

## 5. Cập nhật (Update)

### 5.1 Phương án: Script `update.sh`

Khi cần update code mới, tạo gói update nhẹ (chỉ chứa file thay đổi):

```bash
# Trên máy dev:
tar czf bmc-inet11a-tx-update.tar.gz \
    update-tx.sh \
    web/ core/tx/ systemd/system/

# Trên thiết bị TX:
tar xzf bmc-inet11a-tx-update.tar.gz
sudo ./update-tx.sh
```

**`update-tx.sh` thực hiện:**
```bash
#!/bin/bash
set -e
DEST="/home/bmc/core/data-diode"

echo "=== BMC iNET-11A TX Update ==="

# 1. Dừng services
sudo systemctl stop diode-web diode-send diode-config-tx

# 2. Backup
cp -r $DEST/web $DEST/web.bak.$(date +%Y%m%d)

# 3. Copy code mới
cp -r web/* $DEST/web/
cp -r core/tx/* $DEST/bin/

# 4. Update systemd (nếu cần)
cp systemd/system/diode-*.service /etc/systemd/system/
sudo systemctl daemon-reload

# 5. Restart services
sudo systemctl start diode-web diode-send diode-config-tx

echo "=== Update hoàn tất ==="
```

### 5.2 Update từ xa (Remote)

Nếu có SSH access đến thiết bị qua mạng quản trị:

```bash
# Từ máy dev, deploy trực tiếp (giống workflow hiện tại):
scp -r web/* bmc@<TX_IP>:/home/bmc/core/data-diode/web/
ssh bmc@<TX_IP> "sudo systemctl restart diode-web"
```

---

## 6. Giấu code Python (Cython)

### Build `.so` từ `.py`:

```bash
# Cài Cython
pip install cython

# Compile từng file
cython3 --embed app.py         # → app.c
gcc -O2 -o app app.c $(python3-config --cflags --ldflags)

# Hoặc compile thành shared object:
cythonize -i app.py            # → app.cpython-312-x86_64-linux-gnu.so
```

### Quy trình đóng gói với Cython:

1. **Dev**: viết code `.py` bình thường
2. **Build**: chạy script compile `.py` → `.so` trên máy cùng arch (ARM/x86)
3. **Package**: tar.gz chỉ chứa `.so` (không có `.py`)
4. **Deploy**: install bình thường, Python import `.so` thay `.py`

> ⚠ **Lưu ý**: Phải compile trên cùng kiến trúc CPU và phiên bản Python với thiết bị đích.

---

## 7. Danh sách Services đầy đủ

### TX (11 services)
| Service | Type | Mô tả |
|---------|------|-------|
| `diode-web` | Flask | Web quản trị TX |
| `diode-send` | Python | Gửi file qua diode |
| `diode-config-tx` | Python | Gửi config sang RX |
| `diode-tcp-tx` | socat | TCP forwarder |
| `diode-udp-tx` | socat | UDP forwarder |
| `diode-bodycam-udp-tx1` | socat | Video stream 1 |
| `diode-bodycam-udp-tx2` | socat | Video stream 2 |
| `diode-syslog-tx` | socat | SysLog forwarder |
| `diode-snmptrap-tx` | socat | SNMP trap forwarder |
| `diode-srt-tx` | socat | SRT stream |
| `diode-arp` | oneshot | Set static ARP |

### RX (10 services)
| Service | Type | Mô tả |
|---------|------|-------|
| `diode-web-rx` | Flask | Web giám sát RX |
| `diode-receive` | Python | Nhận file từ diode |
| `diode-push` | Python | Đẩy file tới server đích |
| `diode-config-rx` | Python | Nhận config + quản lý service |
| `diode-tcp-rx` | socat | TCP receiver |
| `diode-udp-rx` | socat | UDP receiver |
| `diode-bodycam-udp-rx1` | socat | Video receive 1 |
| `diode-bodycam-udp-rx2` | socat | Video receive 2 |
| `diode-syslog-rx` | socat | SysLog receiver |
| `diode-snmptrap-rx` | socat | SNMP trap receiver |

---

## 8. Checklist Deploy

### Fresh Install
- [ ] Chuẩn bị OS Ubuntu Server trên thiết bị
- [ ] Xác định MAC address của RX (`ip link show enp1s0`)
- [ ] Chạy `install-tx.sh` trên TX (nhập MAC RX)
- [ ] Chạy `install-rx.sh` trên RX
- [ ] Kiểm tra: `ping 10.10.2.3` từ TX (qua diode)
- [ ] Truy cập `http://<TX_IP>:5000` → đăng nhập
- [ ] Truy cập `http://<RX_IP>:5000` → đăng nhập
- [ ] Test truyền file FTP/SFTP
- [ ] Test enable/disable service đồng bộ TX→RX

### Update
- [ ] Chạy `update-tx.sh` / `update-rx.sh`
- [ ] Kiểm tra: tất cả services hoạt động (`systemctl status diode-*`)
- [ ] Test chức năng đã update
