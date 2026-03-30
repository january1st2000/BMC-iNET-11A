"""
Business logic: ServiceManager, UserManager, ConfigManager.
On Windows (preview mode), systemctl/useradd commands are mocked.
"""
import subprocess
import platform
import logging
import os

from db import get_db

logger = logging.getLogger('diode_web')
IS_LINUX = platform.system() == 'Linux'

# ============================================================================
# Service Manager
# ============================================================================

MANAGED_SERVICES = [
    {"id": "file_transfer", "name": "File Transfer", "unit": "diode-send.service", "group": "protocol"},
    {"id": "tcp_forwarder", "name": "TCP Forwarder", "unit": "diode-tcp-tx.service", "group": "protocol"},
    {"id": "udp_forwarder", "name": "UDP Forwarder", "unit": "diode-udp-tx.service", "group": "protocol"},
    {"id": "video_streaming", "name": "Video Streaming", "unit": "diode-bodycam-udp-tx1.service", "group": "video"},
    {"id": "syslog_forwarder", "name": "SysLog", "unit": "diode-syslog-tx.service", "group": "monitoring"},
    {"id": "snmptrap_forwarder", "name": "SNMP Traps", "unit": "diode-snmptrap-tx.service", "group": "monitoring"},
]

# Bodycam paired units (toggled together)
BODYCAM_TX_UNITS = [
    "diode-bodycam-udp-tx1.service",
    "diode-bodycam-udp-tx2.service",
]

# Services that are toggled together with file_transfer
FILE_SHARING_UNITS = [
    "vsftpd.service",    # FTP
    "ssh.service",       # sFTP
    "smbd.service",      # Samba
    "nmbd.service",      # Samba NetBIOS
    "nfs-server.service", # NFS
]


def _run_cmd(cmd: list, use_sudo: bool = True) -> tuple:
    """Run a system command, return (success, output). Prepends sudo on Linux."""
    if not IS_LINUX:
        logger.info(f"[MOCK] {' '.join(cmd)}")
        return True, "OK (mocked)"
    try:
        full_cmd = ["sudo"] + cmd if use_sudo else cmd
        result = subprocess.run(full_cmd, capture_output=True, text=True, timeout=10)
        return result.returncode == 0, result.stdout.strip() or result.stderr.strip()
    except Exception as e:
        return False, str(e)


def get_all_services():
    """Return list of services with their current status."""
    services = []
    for svc in MANAGED_SERVICES:
        status = get_service_status(svc['unit'])
        services.append({**svc, **status})
    return services


def get_service_status(unit: str) -> dict:
    """Get active and enabled status of a systemd unit."""
    if not IS_LINUX:
        return {"active": False, "enabled": False, "status_text": "mocked"}

    active_ok, active_out = _run_cmd(["systemctl", "is-active", unit])
    enabled_ok, enabled_out = _run_cmd(["systemctl", "is-enabled", unit])
    return {
        "active": active_out.strip() == "active",
        "enabled": enabled_out.strip() == "enabled",
        "status_text": active_out.strip(),
    }


def service_action(service_id: str, action: str) -> tuple:
    """Perform an action on a service.
    'set_enabled'  = enable + start
    'set_disabled' = stop + disable
    """
    valid = ('start', 'stop', 'enable', 'disable', 'set_enabled', 'set_disabled')
    if action not in valid:
        return False, "Invalid action"

    unit = None
    for svc in MANAGED_SERVICES:
        if svc['id'] == service_id:
            unit = svc['unit']
            break
    if not unit:
        return False, "Service not found"

    if action == 'set_enabled':
        _run_cmd(["systemctl", "enable", unit])
        ok, msg = _run_cmd(["systemctl", "start", unit])
        # Also enable/start file sharing services
        if service_id == 'file_transfer':
            for fsu in FILE_SHARING_UNITS:
                _run_cmd(["systemctl", "enable", fsu])
                _run_cmd(["systemctl", "start", fsu])
            logger.info("File sharing services enabled")
            _sync_config_key_and_json('file_transfer_enabled', '1')
        # Video streaming: toggle both bodycam units + UFW
        if service_id == 'video_streaming':
            for bcu in BODYCAM_TX_UNITS:
                _run_cmd(["systemctl", "enable", bcu])
                _run_cmd(["systemctl", "start", bcu])
            # Allow UFW ports
            config = get_server_config()
            p1 = config.get('video_listen_port1', '46465')
            p2 = config.get('video_listen_port2', '46464')
            _run_cmd(['ufw', 'allow', f'{p1}/udp'])
            _run_cmd(['ufw', 'allow', f'{p2}/udp'])
            _sync_config_key_and_json('video_enabled', '1')
            logger.info("Video streaming services enabled")
        # Syslog: create unit if needed + UFW
        if service_id == 'syslog_forwarder':
            config = get_server_config()
            _ensure_socat_unit('diode-syslog-tx.service',
                              config.get('syslog_listen_port', '514'), '1021',
                              'Diode SysLog TX Forwarder')
            _run_cmd(['ufw', 'allow', f"{config.get('syslog_listen_port', '514')}/udp"])
            _sync_config_key_and_json('syslog_enabled', '1')
            logger.info("SysLog forwarder enabled")
        # SNMP Traps: create unit if needed + UFW
        if service_id == 'snmptrap_forwarder':
            config = get_server_config()
            _ensure_socat_unit('diode-snmptrap-tx.service',
                              config.get('snmptrap_listen_port', '162'), '1022',
                              'Diode SNMP Trap TX Forwarder')
            _run_cmd(['ufw', 'allow', f"{config.get('snmptrap_listen_port', '162')}/udp"])
            _sync_config_key_and_json('snmptrap_enabled', '1')
            logger.info("SNMP Trap forwarder enabled")
        # TCP forwarder
        if service_id == 'tcp_forwarder':
            _sync_config_key_and_json('tcp_enabled', '1')
        # UDP forwarder
        if service_id == 'udp_forwarder':
            _sync_config_key_and_json('udp_enabled', '1')
        return ok, msg
    elif action == 'set_disabled':
        _run_cmd(["systemctl", "stop", unit])
        ok, msg = _run_cmd(["systemctl", "disable", unit])
        # Also stop/disable file sharing services
        if service_id == 'file_transfer':
            for fsu in FILE_SHARING_UNITS:
                _run_cmd(["systemctl", "stop", fsu])
                _run_cmd(["systemctl", "disable", fsu])
            logger.info("File sharing services disabled")
            _sync_config_key_and_json('file_transfer_enabled', '0')
        # Video streaming: toggle both bodycam units + UFW
        if service_id == 'video_streaming':
            for bcu in BODYCAM_TX_UNITS:
                _run_cmd(["systemctl", "stop", bcu])
                _run_cmd(["systemctl", "disable", bcu])
            config = get_server_config()
            p1 = config.get('video_listen_port1', '46465')
            p2 = config.get('video_listen_port2', '46464')
            _run_cmd(['ufw', 'deny', f'{p1}/udp'])
            _run_cmd(['ufw', 'deny', f'{p2}/udp'])
            _sync_config_key_and_json('video_enabled', '0')
            logger.info("Video streaming services disabled")
        # Syslog: UFW deny
        if service_id == 'syslog_forwarder':
            config = get_server_config()
            _run_cmd(['ufw', 'deny', f"{config.get('syslog_listen_port', '514')}/udp"])
            _sync_config_key_and_json('syslog_enabled', '0')
            logger.info("SysLog forwarder disabled")
        # SNMP Traps: UFW deny
        if service_id == 'snmptrap_forwarder':
            config = get_server_config()
            _run_cmd(['ufw', 'deny', f"{config.get('snmptrap_listen_port', '162')}/udp"])
            _sync_config_key_and_json('snmptrap_enabled', '0')
            logger.info("SNMP Trap forwarder disabled")
        # TCP forwarder
        if service_id == 'tcp_forwarder':
            _sync_config_key_and_json('tcp_enabled', '0')
        # UDP forwarder
        if service_id == 'udp_forwarder':
            _sync_config_key_and_json('udp_enabled', '0')
        return ok, msg

    return _run_cmd(["systemctl", action, unit])


# ============================================================================
# User Manager – Multi-Service (FTP, sFTP, Samba, NFS)
# ============================================================================

BASE_DATA_DIR = "/home/bmc/data"

SERVICE_TYPES = {
    'ftp':   {'name': 'FTP',   'dir': 'ftp'},
    'sftp':  {'name': 'sFTP',  'dir': 'sftp', 'base': '/srv/sftp'},
    'samba': {'name': 'Samba', 'dir': 'samba'},
    'nfs':   {'name': 'NFS',   'dir': 'nfs'},
}


def _user_home(service_type: str, username: str) -> str:
    """Get user home dir. sFTP uses /srv/sftp/<user>, others use /home/bmc/data/<svc>/<user>"""
    svc = SERVICE_TYPES.get(service_type, {})
    base = svc.get('base', BASE_DATA_DIR)
    if 'base' in svc:
        return os.path.join(base, username)
    return os.path.join(BASE_DATA_DIR, svc.get('dir', service_type), username)


def get_all_users():
    """Get all diode users from DB."""
    conn = get_db()
    users = conn.execute("SELECT * FROM diode_users ORDER BY created_at DESC").fetchall()
    conn.close()
    return [dict(u) for u in users]


def create_user(username: str, password: str, service_type: str = 'ftp') -> tuple:
    """Create a new diode user for the specified service type."""
    if service_type not in SERVICE_TYPES:
        return False, f"Invalid service type: {service_type}"

    # Check duplicate in DB
    conn = get_db()
    existing = conn.execute("SELECT id FROM diode_users WHERE username = ?", (username,)).fetchone()
    conn.close()
    if existing:
        return False, f"User '{username}' đã tồn tại"

    # Check duplicate Linux user
    if IS_LINUX:
        import subprocess as sp
        result = sp.run(["id", username], capture_output=True)
        if result.returncode == 0:
            return False, f"Linux user '{username}' đã tồn tại trên hệ thống"

    home_dir = _user_home(service_type, username)

    if IS_LINUX:
        # Ensure parent dir exists (respect 'base' override for sftp)
        svc = SERVICE_TYPES[service_type]
        if 'base' in svc:
            parent = svc['base']
        else:
            parent = os.path.join(BASE_DATA_DIR, svc['dir'])
        os.makedirs(parent, exist_ok=True)

        if service_type == 'ftp':
            ok, msg = _create_ftp_user(username, password, home_dir)
        elif service_type == 'sftp':
            ok, msg = _create_sftp_user(username, password, home_dir)
        elif service_type == 'samba':
            ok, msg = _create_samba_user(username, password, home_dir)
        elif service_type == 'nfs':
            ok, msg = _create_nfs_user(username, home_dir)
        else:
            return False, "Unknown service type"

        if not ok:
            return False, msg
    else:
        logger.info(f"[MOCK] Creating {service_type} user {username} at {home_dir}")

    # Save to DB
    try:
        conn = get_db()
        conn.execute(
            "INSERT INTO diode_users (username, home_dir, service_type) VALUES (?, ?, ?)",
            (username, home_dir, service_type)
        )
        conn.commit()
        conn.close()
        return True, f"User created ({SERVICE_TYPES[service_type]['name']})"
    except Exception as e:
        return False, str(e)


# --- Per-Service Create ---

def _create_ftp_user(username, password, home_dir):
    """FTP: Linux user with nologin shell."""
    ok, msg = _run_cmd(["useradd", "--create-home", "--home-dir", home_dir, "--shell", "/usr/sbin/nologin", username])
    if not ok and "already exists" not in msg:
        return False, f"useradd failed: {msg}"
    _set_linux_password(username, password)
    _run_cmd(["chown", f"{username}:{username}", home_dir])
    _run_cmd(["chmod", "755", home_dir])
    return True, "OK"


def _create_sftp_user(username, password, home_dir):
    """sFTP: Linux user in sftpusers group, chroot compatible dirs."""
    ok, msg = _run_cmd(["useradd", "--create-home", "--home-dir", home_dir, "--shell", "/usr/sbin/nologin", "-G", "sftpusers", username])
    if not ok and "already exists" not in msg:
        return False, f"useradd failed: {msg}"
    _set_linux_password(username, password)
    # Create upload subdir FIRST (before locking down chroot dir)
    upload_dir = os.path.join(home_dir, "upload")
    _run_cmd(["mkdir", "-p", upload_dir])
    _run_cmd(["chown", f"{username}:{username}", upload_dir])
    _run_cmd(["chmod", "755", upload_dir])
    # Chroot requirement: chroot dir must be owned by root
    _run_cmd(["chown", "root:root", home_dir])
    _run_cmd(["chmod", "755", home_dir])
    return True, "OK"


def _create_samba_user(username, password, home_dir):
    """Samba: Linux user + smbpasswd + smb.conf share."""
    ok, msg = _run_cmd(["useradd", "--create-home", "--home-dir", home_dir, "--shell", "/usr/sbin/nologin", username])
    if not ok and "already exists" not in msg:
        return False, f"useradd failed: {msg}"
    _set_linux_password(username, password)
    # Samba password
    import subprocess as sp
    proc = sp.Popen(["sudo", "smbpasswd", "-a", "-s", username], stdin=sp.PIPE, stdout=sp.PIPE, stderr=sp.PIPE)
    proc.communicate(input=f"{password}\n{password}\n".encode())
    # Add share to smb.conf
    _add_samba_share(username, home_dir)
    _run_cmd(["chown", f"{username}:{username}", home_dir])
    _run_cmd(["chmod", "755", home_dir])
    return True, "OK"


def _create_nfs_user(username, home_dir):
    """NFS: directory + /etc/exports entry."""
    _run_cmd(["mkdir", "-p", home_dir])
    _run_cmd(["chmod", "777", home_dir])
    # Add export line via sudo
    export_line = f"{home_dir} *(rw,sync,no_subtree_check,no_root_squash)\n"
    try:
        result = subprocess.run(["grep", home_dir, "/etc/exports"],
                                capture_output=True, text=True)
        if result.returncode != 0:
            proc = subprocess.Popen(
                ["sudo", "tee", "-a", "/etc/exports"],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE
            )
            proc.communicate(input=export_line.encode())
            _run_cmd(["exportfs", "-ra"])
    except Exception as e:
        logger.error(f"Failed to update /etc/exports: {e}")
    return True, "OK"


def _set_linux_password(username, password):
    """Set Linux password via chpasswd."""
    import subprocess as sp
    proc = sp.Popen(["sudo", "chpasswd"], stdin=sp.PIPE, stdout=sp.PIPE, stderr=sp.PIPE)
    proc.communicate(input=f"{username}:{password}".encode())


# --- Samba config helpers ---

def _add_samba_share(username: str, home_dir: str):
    """Append a Samba share section in smb.conf via sudo."""
    smb_conf = "/etc/samba/smb.conf"
    share_block = f"""
[{username}]
   comment = Data Diode Upload - {username}
   path = {home_dir}
   browsable = yes
   guest ok = no
   read only = no
   writable = yes
   valid users = {username}
   create mask = 0644
   directory mask = 0755
"""
    try:
        # Check if share already exists (readable by all)
        result = subprocess.run(["grep", f"[{username}]", smb_conf],
                                capture_output=True, text=True)
        if result.returncode != 0:
            # Append share block via sudo tee
            proc = subprocess.Popen(
                ["sudo", "tee", "-a", smb_conf],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE
            )
            proc.communicate(input=share_block.encode())
            _run_cmd(["systemctl", "reload", "smbd"])
            logger.info(f"Added Samba share [{username}]")
    except Exception as e:
        logger.error(f"Failed to update smb.conf: {e}")


def _remove_samba_share(username: str):
    """Remove a user's share section from smb.conf via sudo."""
    smb_conf = "/etc/samba/smb.conf"
    try:
        with open(smb_conf, 'r') as f:
            lines = f.readlines()
        new_lines = []
        skip = False
        for line in lines:
            if line.strip() == f"[{username}]":
                skip = True
                continue
            if skip and line.strip().startswith('['):
                skip = False
            if not skip:
                new_lines.append(line)
        # Write back via sudo tee
        new_content = ''.join(new_lines)
        proc = subprocess.Popen(
            ["sudo", "tee", smb_conf],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE
        )
        proc.communicate(input=new_content.encode())
        _run_cmd(["systemctl", "reload", "smbd"])
    except Exception as e:
        logger.error(f"Failed to remove samba share: {e}")


def _remove_nfs_export(home_dir: str):
    """Remove NFS export line from /etc/exports via sudo."""
    try:
        with open("/etc/exports", "r") as f:
            lines = f.readlines()
        new_lines = [l for l in lines if home_dir not in l]
        new_content = ''.join(new_lines)
        proc = subprocess.Popen(
            ["sudo", "tee", "/etc/exports"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE
        )
        proc.communicate(input=new_content.encode())
        _run_cmd(["exportfs", "-ra"])
    except Exception as e:
        logger.error(f"Failed to update /etc/exports: {e}")


# --- Delete User ---

def delete_user(user_id: int) -> tuple:
    """Delete a diode user and clean up per service type."""
    conn = get_db()
    user = conn.execute("SELECT * FROM diode_users WHERE id = ?", (user_id,)).fetchone()
    if not user:
        conn.close()
        return False, "User not found"

    username = user['username']
    service_type = user['service_type'] if 'service_type' in user.keys() else 'ftp'
    home_dir = user['home_dir']

    if IS_LINUX:
        # Remove Linux user (if ftp/sftp/samba)
        if service_type in ('ftp', 'sftp', 'samba'):
            _run_cmd(["userdel", "-r", username])

        # Service-specific cleanup
        if service_type == 'samba':
            _run_cmd(["smbpasswd", "-x", username])
            _remove_samba_share(username)
        elif service_type == 'nfs':
            _remove_nfs_export(home_dir)

        # Clean up home dir if still exists (root-owned chroot dirs)
        if home_dir and os.path.isdir(home_dir):
            import shutil
            try:
                shutil.rmtree(home_dir)
                logger.info(f"Removed home dir: {home_dir}")
            except Exception as e:
                _run_cmd(["rm", "-rf", home_dir])
                logger.warning(f"Fallback rm -rf {home_dir}: {e}")

    conn.execute("DELETE FROM diode_users WHERE id = ?", (user_id,))
    conn.commit()
    conn.close()
    return True, f"User '{username}' deleted"


# ============================================================================
# Config Manager
# ============================================================================

def get_server_config() -> dict:
    """Get all server config as a dict."""
    conn = get_db()
    rows = conn.execute("SELECT config_key, config_value FROM server_config").fetchall()
    conn.close()
    return {row['config_key']: row['config_value'] for row in rows}


CONFIG_JSON_PATH = '/home/bmc/core/data-diode/etc/diode_config.json'


def _sync_config_key_and_json(key: str, value: str):
    """Write a single config key to DB + rewrite JSON for diode sync."""
    import json
    conn = get_db()
    conn.execute(
        """INSERT INTO server_config (config_key, config_value, updated_at)
           VALUES (?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT(config_key)
           DO UPDATE SET config_value = excluded.config_value, updated_at = CURRENT_TIMESTAMP""",
        (key, value)
    )
    conn.commit()
    rows = conn.execute("SELECT config_key, config_value FROM server_config").fetchall()
    conn.close()
    full_config = {row['config_key']: row['config_value'] for row in rows}
    try:
        os.makedirs(os.path.dirname(CONFIG_JSON_PATH), exist_ok=True)
        with open(CONFIG_JSON_PATH, 'w') as f:
            json.dump(full_config, f)
        logger.info(f"Config JSON synced: {key}={value}")
    except Exception as e:
        logger.error(f"Failed to write config JSON: {e}")


def update_server_config(config: dict) -> tuple:
    """Update server config values and write JSON for diode config sync."""
    import json

    conn = get_db()

    # Read old listen ports BEFORE updating (for ufw rule swap)
    old_ports = {}
    if IS_LINUX:
        for key in ('tcp_listen_port', 'udp_listen_port'):
            row = conn.execute(
                "SELECT config_value FROM server_config WHERE config_key = ?", (key,)
            ).fetchone()
            old_ports[key] = row['config_value'] if row else None

    for key, value in config.items():
        conn.execute(
            """INSERT INTO server_config (config_key, config_value, updated_at)
               VALUES (?, ?, CURRENT_TIMESTAMP)
               ON CONFLICT(config_key)
               DO UPDATE SET config_value = excluded.config_value, updated_at = CURRENT_TIMESTAMP""",
            (key, value)
        )
    conn.commit()

    # Read full config back and write JSON for the config sender service
    rows = conn.execute("SELECT config_key, config_value FROM server_config").fetchall()
    conn.close()
    full_config = {row['config_key']: row['config_value'] for row in rows}

    try:
        os.makedirs(os.path.dirname(CONFIG_JSON_PATH), exist_ok=True)
        with open(CONFIG_JSON_PATH, 'w') as f:
            json.dump(full_config, f)
        logger.info(f"Config JSON written to {CONFIG_JSON_PATH}")
    except Exception as e:
        logger.error(f"Failed to write config JSON: {e}")

    # Update TX socat/tcp services if listen ports changed
    if IS_LINUX:
        _update_tx_udp_service(full_config)
        _update_tx_tcp_service(full_config, old_ports.get('tcp_listen_port'))
        _update_bodycam_tx_services(full_config)
        _update_syslog_tx_service(full_config)
        _update_snmptrap_tx_service(full_config)

    return True, "Configuration saved"


def _update_ufw_port(old_port, new_port, proto='tcp'):
    """Deny old port and allow new port in ufw."""
    if old_port and old_port != new_port:
        _run_cmd(['ufw', 'deny', f'{old_port}/{proto}'])
        logger.info(f"ufw: denied {old_port}/{proto}")
    _run_cmd(['ufw', 'allow', f'{new_port}/{proto}'])
    logger.info(f"ufw: allowed {new_port}/{proto}")


def _get_current_listen_port(svc_path, keyword='LISTEN:'):
    """Extract listen port from a socat ExecStart line."""
    try:
        if os.path.exists(svc_path):
            with open(svc_path, 'r') as f:
                for line in f:
                    if line.strip().startswith('ExecStart=') and keyword in line:
                        # e.g. socat UDP4-LISTEN:1234,fork ...
                        part = line.split(keyword)[1]
                        return part.split(',')[0].split()[0]
    except Exception:
        pass
    return None


def _update_tx_udp_service(config: dict):
    """Rewrite diode-udp-tx.service if listen port changed + update ufw."""
    listen_port = config.get('udp_listen_port', '1234')
    svc_path = '/etc/systemd/system/diode-udp-tx.service'
    new_exec = f'/usr/bin/socat UDP4-LISTEN:{listen_port},fork UDP4-DATAGRAM:10.10.2.3:1001'

    old_port = _get_current_listen_port(svc_path, 'LISTEN:')
    current_exec = ''
    try:
        if os.path.exists(svc_path):
            with open(svc_path, 'r') as f:
                for line in f:
                    if line.strip().startswith('ExecStart='):
                        current_exec = line.strip().split('=', 1)[1]
    except Exception:
        pass

    if current_exec != new_exec:
        svc_content = f"""[Unit]
Description=Diode UDP TX Forwarder (UDP Port {listen_port})
After=network-online.target
Wants=network-online.target

[Service]
ExecStart={new_exec}
Restart=always

[Install]
WantedBy=multi-user.target
"""
        try:
            proc = subprocess.run(
                ['sudo', 'tee', svc_path],
                input=svc_content.encode(), capture_output=True, timeout=10
            )
            _run_cmd(['systemctl', 'daemon-reload'])
            _run_cmd(['systemctl', 'restart', 'diode-udp-tx'])
            _update_ufw_port(old_port, listen_port, 'udp')
            logger.info(f"Updated diode-udp-tx.service: listen={listen_port}")
        except Exception as e:
            logger.error(f"Failed to update UDP TX service: {e}")


def _update_tx_tcp_service(config: dict, old_port: str = None):
    """Restart diode-tcp-tx.service if TCP listen port changed + update ufw."""
    new_port = config.get('tcp_listen_port', '8888')
    if not old_port:
        old_port = new_port

    _run_cmd(['systemctl', 'restart', 'diode-tcp-tx'])

    if old_port != new_port:
        _update_ufw_port(old_port, new_port, 'tcp')

    logger.info(f"Restarted diode-tcp-tx (port: {old_port} -> {new_port})")


def _update_bodycam_tx_services(config: dict):
    """Rewrite bodycam TX socat services if listen ports changed."""
    port1 = config.get('video_listen_port1', '46465')
    port2 = config.get('video_listen_port2', '46464')

    units = [
        ('diode-bodycam-udp-tx1.service', port1, '1011',
         f'Diode BodyCAM UDP TX 1 Forwarder (UDP Port {port1})'),
        ('diode-bodycam-udp-tx2.service', port2, '1012',
         f'Diode BodyCAM UDP TX 2 Forwarder (UDP Port {port2})'),
    ]

    changed = False
    for unit_name, listen_port, internal_port, description in units:
        svc_path = f'/etc/systemd/system/{unit_name}'
        new_exec = f'/usr/bin/socat -d -d UDP4-LISTEN:{listen_port},fork UDP4-DATAGRAM:10.10.2.3:{internal_port}'

        current_exec = ''
        try:
            if os.path.exists(svc_path):
                with open(svc_path, 'r') as f:
                    for line in f:
                        if line.strip().startswith('ExecStart='):
                            current_exec = line.strip().split('=', 1)[1]
        except Exception:
            pass

        if current_exec != new_exec:
            svc_content = f"""[Unit]
Description={description}
After=network-online.target
Wants=network-online.target

[Service]
ExecStart={new_exec}
Restart=always

[Install]
WantedBy=multi-user.target
"""
            try:
                proc = subprocess.run(
                    ['sudo', 'tee', svc_path],
                    input=svc_content.encode(), capture_output=True, timeout=10
                )
                changed = True
                logger.info(f"Updated {unit_name}: listen={listen_port}")
            except Exception as e:
                logger.error(f"Failed to update {unit_name}: {e}")

    if changed:
        _run_cmd(['systemctl', 'daemon-reload'])
        for unit_name, _, _, _ in units:
            _run_cmd(['systemctl', 'restart', unit_name.replace('.service', '')])
        # Update UFW
        _run_cmd(['ufw', 'allow', f'{port1}/udp'])
        _run_cmd(['ufw', 'allow', f'{port2}/udp'])


def _ensure_socat_unit(unit_name, listen_port, internal_port, description):
    """Create a socat systemd unit file if it doesn't exist, then enable/start."""
    svc_path = f'/etc/systemd/system/{unit_name}'
    if os.path.exists(svc_path):
        return  # Already exists
    svc_content = f"""[Unit]
Description={description} (UDP Port {listen_port} to {internal_port})
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/bin/socat -d -d UDP4-LISTEN:{listen_port},fork UDP4-DATAGRAM:10.10.2.3:{internal_port}
Restart=always

[Install]
WantedBy=multi-user.target
"""
    try:
        proc = subprocess.run(
            ['sudo', 'tee', svc_path],
            input=svc_content.encode(), capture_output=True, timeout=10
        )
        _run_cmd(['systemctl', 'daemon-reload'])
        _run_cmd(['systemctl', 'enable', unit_name])
        _run_cmd(['systemctl', 'start', unit_name])
        logger.info(f"Created and started {unit_name}: listen={listen_port}")
    except Exception as e:
        logger.error(f"Failed to create {unit_name}: {e}")


def _update_socat_tx_service(unit_name, listen_port, internal_port, description):
    """Rewrite a single socat TX service if its ExecStart changed."""
    svc_path = f'/etc/systemd/system/{unit_name}'
    new_exec = f'/usr/bin/socat -d -d UDP4-LISTEN:{listen_port},fork UDP4-DATAGRAM:10.10.2.3:{internal_port}'

    current_exec = ''
    try:
        if os.path.exists(svc_path):
            with open(svc_path, 'r') as f:
                for line in f:
                    if line.strip().startswith('ExecStart='):
                        current_exec = line.strip().split('=', 1)[1]
    except Exception:
        pass

    if current_exec != new_exec:
        svc_content = f"""[Unit]
Description={description} (UDP Port {listen_port} to {internal_port})
After=network-online.target
Wants=network-online.target

[Service]
ExecStart={new_exec}
Restart=always

[Install]
WantedBy=multi-user.target
"""
        try:
            proc = subprocess.run(
                ['sudo', 'tee', svc_path],
                input=svc_content.encode(), capture_output=True, timeout=10
            )
            _run_cmd(['systemctl', 'daemon-reload'])
            _run_cmd(['systemctl', 'restart', unit_name.replace('.service', '')])
            logger.info(f"Updated {unit_name}: listen={listen_port}")
        except Exception as e:
            logger.error(f"Failed to update {unit_name}: {e}")


def _update_syslog_tx_service(config: dict):
    """Rewrite diode-syslog-tx if listen port changed."""
    port = config.get('syslog_listen_port', '514')
    _update_socat_tx_service('diode-syslog-tx.service', port, '1021',
                             'Diode SysLog TX Forwarder')


def _update_snmptrap_tx_service(config: dict):
    """Rewrite diode-snmptrap-tx if listen port changed."""
    port = config.get('snmptrap_listen_port', '162')
    _update_socat_tx_service('diode-snmptrap-tx.service', port, '1022',
                             'Diode SNMP Trap TX Forwarder')


# ============================================================================
# Transfer Logs
# ============================================================================

def get_transfer_logs(page: int = 1, per_page: int = 20, status: str = None,
                      date: str = None, filename: str = None, filetype: str = None) -> dict:
    """Get transfer logs with pagination and filtering."""
    conn = get_db()

    where_clauses = []
    params = []

    if status:
        where_clauses.append("status = ?")
        params.append(status)
    if date:
        where_clauses.append("DATE(timestamp) = ?")
        params.append(date)
    if filename:
        where_clauses.append("filename LIKE ?")
        params.append(f"%{filename}%")
    if filetype:
        # Filter by file extension (e.g. '.pdf', '.docx')
        where_clauses.append("LOWER(filename) LIKE ?")
        params.append(f"%.{filetype.lower()}")

    where_sql = ""
    if where_clauses:
        where_sql = "WHERE " + " AND ".join(where_clauses)

    # Count total
    total = conn.execute(
        f"SELECT COUNT(*) as cnt FROM send_logs {where_sql}", params
    ).fetchone()['cnt']

    # Fetch page
    offset = (page - 1) * per_page
    rows = conn.execute(
        f"SELECT * FROM send_logs {where_sql} ORDER BY timestamp DESC LIMIT ? OFFSET ?",
        params + [per_page, offset]
    ).fetchall()

    conn.close()
    return {
        "logs": [dict(r) for r in rows],
        "total": total,
        "page": page,
        "per_page": per_page,
        "total_pages": max(1, (total + per_page - 1) // per_page),
    }


def get_transfer_stats() -> dict:
    """Get quick stats for the device overview."""
    conn = get_db()
    today = conn.execute(
        "SELECT COUNT(*) as cnt, COALESCE(SUM(filesize), 0) as total_bytes "
        "FROM send_logs WHERE DATE(timestamp) = DATE('now') AND status = 'SUCCESS'"
    ).fetchone()
    total = conn.execute(
        "SELECT COUNT(*) as cnt FROM send_logs WHERE status = 'SUCCESS'"
    ).fetchone()
    conn.close()
    return {
        "files_today": today['cnt'],
        "bytes_today": today['total_bytes'],
        "total_files": total['cnt'],
    }


# ============================================================================
# QoS Bandwidth Manager
# ============================================================================

QOS_SCRIPT = '/home/bmc/core/data-diode/core/tx/diode-qos.sh'
QOS_IFACE = 'enp1s0'
QOS_TOTAL_MBIT = 1000

QOS_DEFAULTS = {
    'qos_enabled': 'false',
    'qos_file_pct': '30',
    'qos_tcp_pct': '40',
    'qos_video_pct': '10',
    'qos_syslog_pct': '15',
    'qos_snmp_pct': '5',
}


def get_qos_config() -> dict:
    """Get QoS configuration from DB, with defaults."""
    cfg = get_server_config()
    return {k: cfg.get(k, v) for k, v in QOS_DEFAULTS.items()}


def update_qos_config(data: dict) -> tuple:
    """Update QoS percentages in DB and apply/remove tc rules."""
    # Validate percentages sum to 100
    pct_keys = ['qos_file_pct', 'qos_tcp_pct', 'qos_video_pct',
                'qos_syslog_pct', 'qos_snmp_pct']
    try:
        pcts = {k: int(data.get(k, QOS_DEFAULTS[k])) for k in pct_keys}
        total = sum(pcts.values())
        if total != 100:
            return False, f"Percentages must sum to 100 (got {total})"
        if any(v < 1 for v in pcts.values()):
            return False, "Each service must have at least 1%"
    except (ValueError, TypeError):
        return False, "Invalid percentage values"

    # Save to DB
    conn = get_db()
    for key in pct_keys:
        val = str(pcts[key])
        conn.execute(
            """INSERT INTO server_config (config_key, config_value, updated_at)
               VALUES (?, ?, CURRENT_TIMESTAMP)
               ON CONFLICT(config_key)
               DO UPDATE SET config_value = excluded.config_value,
                             updated_at = CURRENT_TIMESTAMP""",
            (key, val)
        )
    # Save enabled state if provided
    if 'qos_enabled' in data:
        enabled = 'true' if data['qos_enabled'] in (True, 'true') else 'false'
        conn.execute(
            """INSERT INTO server_config (config_key, config_value, updated_at)
               VALUES ('qos_enabled', ?, CURRENT_TIMESTAMP)
               ON CONFLICT(config_key)
               DO UPDATE SET config_value = excluded.config_value,
                             updated_at = CURRENT_TIMESTAMP""",
            (enabled,)
        )
    conn.commit()
    conn.close()

    # Apply or remove rules
    cfg = get_qos_config()
    if cfg['qos_enabled'] == 'true':
        return _apply_qos(pcts)
    else:
        return _remove_qos()


def toggle_qos(enable: bool) -> tuple:
    """Enable or disable QoS."""
    conn = get_db()
    val = 'true' if enable else 'false'
    conn.execute(
        """INSERT INTO server_config (config_key, config_value, updated_at)
           VALUES ('qos_enabled', ?, CURRENT_TIMESTAMP)
           ON CONFLICT(config_key)
           DO UPDATE SET config_value = excluded.config_value,
                         updated_at = CURRENT_TIMESTAMP""",
        (val,)
    )
    conn.commit()
    conn.close()

    if enable:
        cfg = get_qos_config()
        pcts = {
            'qos_file_pct': int(cfg['qos_file_pct']),
            'qos_tcp_pct': int(cfg['qos_tcp_pct']),
            'qos_video_pct': int(cfg['qos_video_pct']),
            'qos_syslog_pct': int(cfg['qos_syslog_pct']),
            'qos_snmp_pct': int(cfg['qos_snmp_pct']),
        }
        return _apply_qos(pcts)
    else:
        return _remove_qos()


def _apply_qos(pcts: dict) -> tuple:
    """Call diode-qos.sh apply."""
    cmd = [
        'sudo', QOS_SCRIPT, 'apply', QOS_IFACE, str(QOS_TOTAL_MBIT),
        str(pcts['qos_file_pct']), str(pcts['qos_tcp_pct']),
        str(pcts['qos_video_pct']), str(pcts['qos_syslog_pct']),
        str(pcts['qos_snmp_pct']),
    ]
    ok, out = _run_cmd(cmd, use_sudo=False)
    return ok, out


def _remove_qos() -> tuple:
    """Call diode-qos.sh remove."""
    cmd = ['sudo', QOS_SCRIPT, 'remove', QOS_IFACE]
    ok, out = _run_cmd(cmd, use_sudo=False)
    return ok, out


def get_qos_status() -> str:
    """Get current tc status output."""
    cmd = [QOS_SCRIPT, 'status', QOS_IFACE]
    ok, out = _run_cmd(cmd, use_sudo=False)
    return out if ok else 'No QoS rules active'
