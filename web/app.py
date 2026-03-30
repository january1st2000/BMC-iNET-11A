#!/usr/bin/env python3
"""
BMC iNET-11A Data Diode – Web Management Interface
Flask application with session-based admin authentication.
"""
import os
import sys
import logging
import functools
import subprocess
from flask import Flask, request, jsonify, session, send_from_directory

# Add web/ dir to path
sys.path.insert(0, os.path.dirname(__file__))

from db import init_db, get_db, hash_password
import services


def _get_iface_ip(iface: str) -> str:
    """Get IPv4 address of a network interface. Returns '' on failure."""
    try:
        out = subprocess.check_output(
            ['ip', '-4', '-o', 'addr', 'show', iface],
            text=True, timeout=3
        ).strip()
        # Format: "2: enp2s0    inet 192.168.1.36/24 ..."
        for part in out.split():
            if '/' in part and '.' in part:
                return part.split('/')[0]
    except Exception:
        pass
    return ''

# ============================================================================
# Flask App
# ============================================================================

app = Flask(__name__, static_folder='static', static_url_path='/static')
app.secret_key = os.environ.get('FLASK_SECRET_KEY', 'bmc-diode-secret-key-change-me')

logging.basicConfig(level=logging.INFO,
                    format='%(asctime)s - %(name)s - %(levelname)s: %(message)s')
logger = logging.getLogger('diode_web')


# ============================================================================
# Auth Middleware
# ============================================================================

def login_required(f):
    """Decorator to require authentication for API routes."""
    @functools.wraps(f)
    def decorated(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({"error": "Authentication required"}), 401
        return f(*args, **kwargs)
    return decorated


# ============================================================================
# Static Files
# ============================================================================

@app.route('/')
def index():
    return send_from_directory(app.static_folder, 'index.html')


# ============================================================================
# Auth Routes
# ============================================================================

@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.get_json()
    username = data.get('username', '')
    password = data.get('password', '')

    conn = get_db()
    user = conn.execute(
        "SELECT * FROM admin_users WHERE username = ?", (username,)
    ).fetchone()
    conn.close()

    if not user or user['password_hash'] != hash_password(password):
        return jsonify({"error": "Invalid credentials"}), 401

    session['user_id'] = user['id']
    session['username'] = user['username']

    return jsonify({
        "success": True,
        "username": user['username'],
        "must_change_password": bool(user['must_change_password']),
    })


@app.route('/api/auth/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({"success": True})


@app.route('/api/auth/check', methods=['GET'])
def auth_check():
    if 'user_id' in session:
        return jsonify({"authenticated": True, "username": session.get('username')})
    return jsonify({"authenticated": False}), 401


@app.route('/api/auth/change-password', methods=['POST'])
@login_required
def change_password():
    data = request.get_json()
    current_pw = data.get('current_password', '')
    new_pw = data.get('new_password', '')

    if not new_pw or len(new_pw) < 4:
        return jsonify({"error": "Password must be at least 4 characters"}), 400

    conn = get_db()
    user = conn.execute(
        "SELECT * FROM admin_users WHERE id = ?", (session['user_id'],)
    ).fetchone()

    if user['password_hash'] != hash_password(current_pw):
        conn.close()
        return jsonify({"error": "Current password is incorrect"}), 400

    conn.execute(
        "UPDATE admin_users SET password_hash = ?, must_change_password = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        (hash_password(new_pw), session['user_id'])
    )
    conn.commit()
    conn.close()
    return jsonify({"success": True, "message": "Password changed successfully"})


# ============================================================================
# Device Status
# ============================================================================

@app.route('/api/status', methods=['GET'])
@login_required
def device_status():
    svc_list = services.get_all_services()
    stats = services.get_transfer_stats()
    # Read port config from server config (same as /api/config/server)
    ports = {}
    try:
        cfg = services.get_server_config()
        ports = {
            'file_transfer': {
                'dest_ip': cfg.get('ftp_host', ''),
                'dest_port': cfg.get('ftp_port', '21'),
            },
            'tcp': {
                'listen': cfg.get('tcp_listen_port', '8888'),
                'dest_ip': cfg.get('tcp_target_ip', ''),
                'dest_port': cfg.get('tcp_target_port', '8888'),
            },
            'udp': {
                'listen': cfg.get('udp_listen_port', '1234'),
                'dest_ip': cfg.get('udp_target_ip', ''),
                'dest_port': cfg.get('udp_target_port', '1234'),
            },
            'video1': {
                'listen': cfg.get('video_listen_port1', '46465'),
                'dest_ip': cfg.get('video_dest_ip', ''),
                'dest_port': cfg.get('video_dest_port1', '46464'),
            },
            'video2': {
                'listen': cfg.get('video_listen_port2', '46464'),
                'dest_ip': cfg.get('video_dest_ip', ''),
                'dest_port': cfg.get('video_dest_port2', '46465'),
            },
            'syslog': {
                'listen': cfg.get('syslog_listen_port', '514'),
                'dest_ip': cfg.get('syslog_dest_ip', ''),
                'dest_port': cfg.get('syslog_dest_port', '514'),
            },
            'snmptrap': {
                'listen': cfg.get('snmptrap_listen_port', '162'),
                'dest_ip': cfg.get('snmptrap_dest_ip', ''),
                'dest_port': cfg.get('snmptrap_dest_port', '162'),
            },
        }
    except Exception:
        pass
    # Get TX public IP from enp2s0
    tx_ip = _get_iface_ip('enp2s0')
    return jsonify({
        "services": svc_list,
        "stats": stats,
        "ports": ports,
        "tx_ip": tx_ip,
    })


# ============================================================================
# QoS Bandwidth Management
# ============================================================================

@app.route('/api/qos', methods=['GET'])
@login_required
def get_qos():
    cfg = services.get_qos_config()
    return jsonify(cfg)


@app.route('/api/qos', methods=['PUT'])
@login_required
def update_qos():
    data = request.get_json()
    ok, msg = services.update_qos_config(data)
    if ok:
        return jsonify({"success": True, "message": msg})
    return jsonify({"error": msg}), 400


@app.route('/api/qos/toggle', methods=['POST'])
@login_required
def toggle_qos():
    data = request.get_json()
    enable = data.get('enabled', False)
    ok, msg = services.toggle_qos(enable)
    if ok:
        return jsonify({"success": True, "message": msg})
    return jsonify({"error": msg}), 400


# ============================================================================
# Service Routes
# ============================================================================

@app.route('/api/services', methods=['GET'])
@login_required
def list_services():
    return jsonify(services.get_all_services())


@app.route('/api/services/<service_id>/<action>', methods=['POST'])
@login_required
def manage_service(service_id, action):
    ok, msg = services.service_action(service_id, action)
    if ok:
        return jsonify({"success": True, "message": msg})
    return jsonify({"error": msg}), 400


# ============================================================================
# User Routes
# ============================================================================

@app.route('/api/users', methods=['GET'])
@login_required
def list_users():
    return jsonify(services.get_all_users())


@app.route('/api/users', methods=['POST'])
@login_required
def create_user():
    data = request.get_json()
    username = data.get('username', '').strip().lower()
    password = data.get('password', '')
    service_type = data.get('service_type', 'ftp')

    if not username or not password:
        return jsonify({"error": "Username and password are required"}), 400
    if not username.isalnum():
        return jsonify({"error": "Username must be alphanumeric"}), 400

    ok, msg = services.create_user(username, password, service_type)
    if ok:
        return jsonify({"success": True, "message": msg}), 201
    return jsonify({"error": msg}), 400


@app.route('/api/users/<int:user_id>', methods=['DELETE'])
@login_required
def remove_user(user_id):
    ok, msg = services.delete_user(user_id)
    if ok:
        return jsonify({"success": True, "message": msg})
    return jsonify({"error": msg}), 400


@app.route('/api/users/<int:user_id>/delete', methods=['POST'])
@login_required
def remove_user_with_password(user_id):
    """Delete user with admin password verification."""
    data = request.get_json()
    admin_password = data.get('admin_password', '')

    if not admin_password:
        return jsonify({"error": "Admin password is required"}), 400

    # Verify admin password
    conn = get_db()
    admin = conn.execute(
        "SELECT * FROM admin_users WHERE id = ?", (session['user_id'],)
    ).fetchone()
    conn.close()

    if not admin or admin['password_hash'] != hash_password(admin_password):
        return jsonify({"error": "Mật khẩu admin không đúng"}), 403

    ok, msg = services.delete_user(user_id)
    if ok:
        return jsonify({"success": True, "message": msg})
    return jsonify({"error": msg}), 400


# ============================================================================
# Config Routes
# ============================================================================

@app.route('/api/config/server', methods=['GET'])
@login_required
def get_config():
    return jsonify(services.get_server_config())


@app.route('/api/config/server', methods=['PUT'])
@login_required
def update_config():
    data = request.get_json()
    ok, msg = services.update_server_config(data)
    if ok:
        return jsonify({"success": True, "message": msg})
    return jsonify({"error": msg}), 400


# ============================================================================
# Transfer Logs
# ============================================================================

@app.route('/api/logs', methods=['GET'])
@login_required
def get_logs():
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    status = request.args.get('status', None)
    date = request.args.get('date', None)
    filename = request.args.get('filename', None)
    filetype = request.args.get('filetype', None)
    return jsonify(services.get_transfer_logs(page, per_page, status, date, filename, filetype))


# ============================================================================
# Video Streaming Logs
# ============================================================================

@app.route('/api/video/logs', methods=['GET'])
@login_required
def video_logs():
    """Get journalctl output from bodycam services."""
    import subprocess, platform
    lines = request.args.get('lines', 100, type=int)
    if platform.system() != 'Linux':
        return jsonify({"output": "[Mock] No journal on Windows"})
    try:
        units = "diode-bodycam-udp-tx1 diode-bodycam-udp-tx2"
        result = subprocess.run(
            f"journalctl -u diode-bodycam-udp-tx1 -u diode-bodycam-udp-tx2 --no-pager --output=short -n {lines}",
            shell=True, capture_output=True, text=True, timeout=10
        )
        return jsonify({"output": result.stdout or result.stderr or "No logs"})
    except Exception as e:
        return jsonify({"output": f"Error: {e}"})


@app.route('/api/tcp/logs')
@login_required
def tcp_logs():
    """Get journalctl output from TCP forwarder service."""
    import subprocess, platform
    lines = request.args.get('lines', 100, type=int)
    if platform.system() != 'Linux':
        return jsonify({"output": "[Mock] No journal on Windows"})
    try:
        result = subprocess.run(
            f"journalctl -u diode-tcp-tx --no-pager --output=short -n {lines}",
            shell=True, capture_output=True, text=True, timeout=10
        )
        return jsonify({"output": result.stdout or result.stderr or "No logs"})
    except Exception as e:
        return jsonify({"output": f"Error: {e}"})


@app.route('/api/udp/logs')
@login_required
def udp_logs():
    """Get journalctl output from UDP forwarder service."""
    import subprocess, platform
    lines = request.args.get('lines', 100, type=int)
    if platform.system() != 'Linux':
        return jsonify({"output": "[Mock] No journal on Windows"})
    try:
        result = subprocess.run(
            f"journalctl -u diode-udp-tx --no-pager --output=short -n {lines}",
            shell=True, capture_output=True, text=True, timeout=10
        )
        return jsonify({"output": result.stdout or result.stderr or "No logs"})
    except Exception as e:
        return jsonify({"output": f"Error: {e}"})


@app.route('/api/syslog/logs')
@login_required
def syslog_logs():
    """Get journalctl output from syslog forwarder service."""
    import subprocess, platform
    lines = request.args.get('lines', 100, type=int)
    if platform.system() != 'Linux':
        return jsonify({"output": "[Mock] No journal on Windows"})
    try:
        result = subprocess.run(
            f"journalctl -u diode-syslog-tx --no-pager --output=short -n {lines}",
            shell=True, capture_output=True, text=True, timeout=10
        )
        return jsonify({"output": result.stdout or result.stderr or "No logs"})
    except Exception as e:
        return jsonify({"output": f"Error: {e}"})


@app.route('/api/snmptrap/logs')
@login_required
def snmptrap_logs():
    """Get journalctl output from SNMP trap forwarder service."""
    import subprocess, platform
    lines = request.args.get('lines', 100, type=int)
    if platform.system() != 'Linux':
        return jsonify({"output": "[Mock] No journal on Windows"})
    try:
        result = subprocess.run(
            f"journalctl -u diode-snmptrap-tx --no-pager --output=short -n {lines}",
            shell=True, capture_output=True, text=True, timeout=10
        )
        return jsonify({"output": result.stdout or result.stderr or "No logs"})
    except Exception as e:
        return jsonify({"output": f"Error: {e}"})


# ============================================================================
# Clear Logs (requires password re-verification)
# ============================================================================

@app.route('/api/clear-logs', methods=['POST'])
@login_required
def clear_logs():
    """Clear log data after verifying admin password."""
    import subprocess, platform
    data = request.get_json()
    password = data.get('password', '')
    log_type = data.get('type', '')

    # Re-verify admin password
    username = session.get('username', '')
    conn = get_db()
    user = conn.execute(
        "SELECT * FROM admin_users WHERE username = ?", (username,)
    ).fetchone()
    if not user or user['password_hash'] != hash_password(password):
        conn.close()
        return jsonify({"error": "Mật khẩu không đúng"}), 403

    try:
        if log_type == 'file_logs':
            conn.execute("DELETE FROM send_logs")
            conn.commit()
            conn.close()
            return jsonify({"success": True, "message": "Đã xóa nhật ký truyền file"})

        conn.close()

        # Journal-based logs
        unit_map = {
            'tcp_logs': 'diode-tcp-tx',
            'udp_logs': 'diode-udp-tx',
            'video_logs': 'diode-bodycam-tx1 -u diode-bodycam-tx2',
            'syslog_logs': 'diode-syslog-tx',
            'snmptrap_logs': 'diode-snmptrap-tx',
        }
        if log_type in unit_map and platform.system() == 'Linux':
            units = unit_map[log_type]
            subprocess.run(
                f"sudo journalctl --rotate -u {units} && sudo journalctl --vacuum-time=1s -u {units}",
                shell=True, capture_output=True, timeout=15
            )
            return jsonify({"success": True, "message": "Đã xóa nhật ký"})

        return jsonify({"error": "Loại log không hợp lệ"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ============================================================================
# Main
# ============================================================================

if __name__ == '__main__':
    init_db()
    logger.info("Database initialized.")
    logger.info("Starting BMC iNET-11A Web Management on port 5000...")
    app.run(host='0.0.0.0', port=5000, debug=False)
