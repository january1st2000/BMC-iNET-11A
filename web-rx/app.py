#!/usr/bin/env python3
"""
BMC iNET-11A Data Diode – RX Web Management Interface
Simplified Flask app: login + device status + received file logs with filtering.
No service toggles, no user management, no config editor.
"""
import os
import sys
import logging
import functools
import subprocess
import platform
from flask import Flask, request, jsonify, session, send_from_directory

sys.path.insert(0, os.path.dirname(__file__))
from db import init_db, get_db, hash_password

# ============================================================================
# Flask App
# ============================================================================

app = Flask(__name__, static_folder='static', static_url_path='/static')
app.secret_key = os.environ.get('FLASK_SECRET_KEY', 'bmc-diode-rx-secret-key')

logging.basicConfig(level=logging.INFO,
                    format='%(asctime)s - %(name)s - %(levelname)s: %(message)s')
logger = logging.getLogger('diode_rx_web')

IS_LINUX = platform.system() == 'Linux'

# RX managed services (read-only status)
RX_SERVICES = [
    {"id": "file_receive", "name": "File Receive", "unit": "diode-receive.service", "group": "protocol"},
    {"id": "file_push", "name": "File Push", "unit": "diode-push.service", "group": "protocol"},
    {"id": "config_receive", "name": "Config Receive", "unit": "diode-config-rx.service", "group": "protocol"},
    {"id": "tcp_forwarder", "name": "TCP Forwarder", "unit": "diode-tcp-rx.service", "group": "protocol"},
    {"id": "udp_forwarder", "name": "UDP Forwarder", "unit": "diode-udp-rx.service", "group": "protocol"},
    {"id": "video_streaming", "name": "Video Streaming", "unit": "diode-bodycam-udp-rx1.service", "group": "video"},
    {"id": "syslog_forwarder", "name": "SysLog", "unit": "diode-syslog-rx.service", "group": "monitoring"},
    {"id": "snmptrap_forwarder", "name": "SNMP Traps", "unit": "diode-snmptrap-rx.service", "group": "monitoring"},
]


# ============================================================================
# Helpers
# ============================================================================

def login_required(f):
    @functools.wraps(f)
    def decorated(*args, **kwargs):
        if 'user_id' not in session:
            return jsonify({"error": "Authentication required"}), 401
        return f(*args, **kwargs)
    return decorated


def get_service_status(unit_name):
    """Get systemd service status with error details (read-only).
    Returns: active (bool), state (active/failed/inactive), exit_code, error."""
    if not IS_LINUX:
        return {"active": False, "state": "inactive", "status_text": "mocked",
                "exit_code": None, "error": None}
    try:
        # Get ActiveState
        r1 = subprocess.run(
            ['systemctl', 'is-active', unit_name],
            capture_output=True, text=True, timeout=5
        )
        active_state = r1.stdout.strip()  # active, inactive, failed, activating

        # Get detailed properties for error info
        r2 = subprocess.run(
            ['systemctl', 'show', unit_name,
             '--property=SubState,ExecMainStatus,Result'],
            capture_output=True, text=True, timeout=5
        )
        props = {}
        for line in r2.stdout.strip().split('\n'):
            if '=' in line:
                k, v = line.split('=', 1)
                props[k.strip()] = v.strip()

        sub_state = props.get('SubState', '')
        exit_code = props.get('ExecMainStatus', '0')
        result_str = props.get('Result', 'success')

        is_active = active_state == 'active'
        is_failed = active_state == 'failed' or result_str not in ('success', '')

        # Build error message for failed services
        error_msg = None
        if is_failed:
            error_msg = f"exit-code={exit_code}" if exit_code != '0' else None
            if result_str and result_str != 'success':
                error_msg = f"{result_str} (code={exit_code})"

        # State: active / failed / inactive
        if is_active:
            state = 'active'
        elif is_failed:
            state = 'failed'
        else:
            state = 'inactive'

        return {
            "active": is_active,
            "state": state,
            "status_text": active_state,
            "exit_code": exit_code if exit_code != '0' else None,
            "error": error_msg,
        }
    except Exception:
        return {"active": False, "state": "unknown", "status_text": "unknown",
                "exit_code": None, "error": None}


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
    return jsonify({"success": True})


# ============================================================================
# Device Status (read-only)
# ============================================================================

@app.route('/api/status', methods=['GET'])
@login_required
def device_status():
    services = []
    for svc in RX_SERVICES:
        status = get_service_status(svc['unit'])
        services.append({**svc, **status})

    # Transfer stats (receive)
    conn = get_db()
    row = conn.execute("""
        SELECT
            COUNT(*) as total,
            SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END) as success,
            SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) as failed,
            SUM(CASE WHEN DATE(timestamp) = DATE('now') THEN 1 ELSE 0 END) as today,
            SUM(CASE WHEN DATE(timestamp) = DATE('now') AND status = 'SUCCESS' THEN filesize ELSE 0 END) as today_bytes
        FROM transfer_logs
    """).fetchone()

    stats = {
        "total_files": row['total'] or 0,
        "success_files": row['success'] or 0,
        "failed_files": row['failed'] or 0,
        "today_files": row['today'] or 0,
        "today_bytes": row['today_bytes'] or 0,
    }

    # Push stats (forward to server)
    push_stats = {"push_success": 0, "push_failed": 0, "push_today": 0}
    try:
        push_row = conn.execute("""
            SELECT
                SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END) as success,
                SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) as failed,
                SUM(CASE WHEN DATE(timestamp) = DATE('now') THEN 1 ELSE 0 END) as today
            FROM push_logs
        """).fetchone()
        if push_row:
            push_stats = {
                "push_success": push_row['success'] or 0,
                "push_failed": push_row['failed'] or 0,
                "push_today": push_row['today'] or 0,
            }
    except Exception:
        pass  # push_logs table may not exist yet

    conn.close()

    return jsonify({"services": services, "stats": stats, "push_stats": push_stats})


# ============================================================================
# Push Logs (forward to server)
# ============================================================================

@app.route('/api/push-logs', methods=['GET'])
@login_required
def get_push_logs():
    """Push logs with filtering — status, date range, search."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    status = request.args.get('status', None)
    date_from = request.args.get('date_from', None)
    date_to = request.args.get('date_to', None)
    search = request.args.get('search', None)

    where_clauses = []
    params = []

    if status:
        where_clauses.append("status = ?")
        params.append(status)
    if date_from:
        where_clauses.append("DATE(timestamp) >= ?")
        params.append(date_from)
    if date_to:
        where_clauses.append("DATE(timestamp) <= ?")
        params.append(date_to)
    if search:
        where_clauses.append("LOWER(filename) LIKE ?")
        params.append(f'%{search.lower()}%')

    where_sql = " AND ".join(where_clauses) if where_clauses else "1=1"

    conn = get_db()
    try:
        count_row = conn.execute(
            f"SELECT COUNT(*) as cnt FROM push_logs WHERE {where_sql}", params
        ).fetchone()
        total = count_row['cnt']

        offset = (page - 1) * per_page
        rows = conn.execute(
            f"SELECT * FROM push_logs WHERE {where_sql} ORDER BY id DESC LIMIT ? OFFSET ?",
            params + [per_page, offset]
        ).fetchall()

        logs = []
        for r in rows:
            logs.append({
                "id": r['id'],
                "timestamp": r['timestamp'],
                "filename": r['filename'],
                "filesize": r['filesize'],
                "status": r['status'],
                "error_msg": r['error_msg'],
                "protocol": r['protocol'],
            })
    except Exception:
        # push_logs table may not exist yet
        total = 0
        logs = []

    conn.close()

    return jsonify({
        "logs": logs,
        "total": total,
        "page": page,
        "per_page": per_page,
        "total_pages": max(1, (total + per_page - 1) // per_page),
    })


@app.route('/api/push-logs/retry', methods=['POST'])
@login_required
def retry_push():
    """Move file from quarantine back to done directory for re-push."""
    import shutil
    data = request.get_json()
    log_id = data.get('id')
    if not log_id:
        return jsonify({"error": "Missing log id"}), 400

    conn = get_db()
    try:
        row = conn.execute("SELECT * FROM push_logs WHERE id = ?", (log_id,)).fetchone()
        if not row:
            conn.close()
            return jsonify({"error": "Log not found"}), 404
        if row['status'] == 'SUCCESS':
            conn.close()
            return jsonify({"error": "File already succeeded"}), 400

        filename = row['filename']  # relative path like "ftp/user1/file.pdf"

        quarantine_dir = '/home/bmc/quarantine/'
        done_dir = '/home/bmc/done/'

        src = os.path.join(quarantine_dir, filename)
        dst = os.path.join(done_dir, filename)

        logger.info(f"Retry: src={src} dst={dst} exists={os.path.exists(src)}")

        if not os.path.exists(src):
            conn.close()
            return jsonify({"error": f"File không tìm thấy trong quarantine: {filename}"}), 404

        # Create destination directory
        dst_dir = os.path.dirname(dst)
        try:
            os.makedirs(dst_dir, exist_ok=True)
        except OSError as e:
            conn.close()
            return jsonify({"error": f"Cannot create dir {dst_dir}: {e}"}), 500

        # Copy file (web runs as root, so this should work)
        try:
            shutil.copy2(src, dst)
        except Exception as e:
            conn.close()
            return jsonify({"error": f"Copy failed: {e}"}), 500

        # Verify copy succeeded
        if not os.path.exists(dst):
            conn.close()
            return jsonify({"error": "Copy seemed to succeed but file not found at destination"}), 500

        # Remove from quarantine
        try:
            os.remove(src)
        except OSError:
            pass  # Not critical

        # Delete old log entry — diode-push will create a new one with actual result
        conn.execute("DELETE FROM push_logs WHERE id = ?", (log_id,))
        conn.commit()
        conn.close()

        logger.info(f"Retry OK: {filename} → {dst}")
        return jsonify({"success": True, "message": f"File {filename} đã được đưa vào hàng chờ đẩy lại"})

    except Exception as e:
        conn.close()
        logger.error(f"Retry error: {e}")
        return jsonify({"error": str(e)}), 500


# ============================================================================
# Transfer Logs (with filtering)
# ============================================================================

@app.route('/api/logs', methods=['GET'])
@login_required
def get_logs():
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    status = request.args.get('status', None)
    date_from = request.args.get('date_from', None)
    date_to = request.args.get('date_to', None)
    file_type = request.args.get('file_type', None)
    search = request.args.get('search', None)

    # Build query
    where_clauses = []
    params = []

    if status:
        where_clauses.append("status = ?")
        params.append(status)

    if date_from:
        where_clauses.append("DATE(timestamp) >= ?")
        params.append(date_from)

    if date_to:
        where_clauses.append("DATE(timestamp) <= ?")
        params.append(date_to)

    if file_type:
        where_clauses.append("LOWER(filename) LIKE ?")
        params.append(f'%{file_type.lower()}')

    if search:
        where_clauses.append("LOWER(filename) LIKE ?")
        params.append(f'%{search.lower()}%')

    where_sql = " AND ".join(where_clauses) if where_clauses else "1=1"

    conn = get_db()

    # Total count with filters
    count_row = conn.execute(
        f"SELECT COUNT(*) as cnt FROM transfer_logs WHERE {where_sql}", params
    ).fetchone()
    total = count_row['cnt']

    # Paginated data
    offset = (page - 1) * per_page
    rows = conn.execute(
        f"SELECT * FROM transfer_logs WHERE {where_sql} ORDER BY id DESC LIMIT ? OFFSET ?",
        params + [per_page, offset]
    ).fetchall()

    conn.close()

    logs = []
    for r in rows:
        logs.append({
            "id": r['id'],
            "timestamp": r['timestamp'],
            "filename": r['filename'],
            "filesize": r['filesize'],
            "status": r['status'],
        })

    return jsonify({
        "logs": logs,
        "total": total,
        "page": page,
        "per_page": per_page,
        "total_pages": max(1, (total + per_page - 1) // per_page),
    })


@app.route('/api/logs/file-types', methods=['GET'])
@login_required
def get_file_types():
    """Return distinct file extensions found in logs."""
    conn = get_db()
    rows = conn.execute("""
        SELECT DISTINCT
            CASE
                WHEN INSTR(filename, '.') > 0
                THEN LOWER(SUBSTR(filename, INSTR(filename, '.') - LENGTH(filename)))
                ELSE ''
            END as ext
        FROM transfer_logs
        WHERE filename LIKE '%.%'
        ORDER BY ext
    """).fetchall()
    conn.close()

    # Extract extensions more reliably in Python
    conn = get_db()
    all_files = conn.execute("SELECT DISTINCT filename FROM transfer_logs").fetchall()
    conn.close()

    extensions = set()
    for row in all_files:
        fn = row['filename']
        if '.' in fn:
            ext = '.' + fn.rsplit('.', 1)[-1].lower()
            if len(ext) <= 10:  # skip very long "extensions"
                extensions.add(ext)

    return jsonify(sorted(extensions))


# ============================================================================
# Video Streaming Logs (RX)
# ============================================================================

@app.route('/api/video/logs', methods=['GET'])
@login_required
def video_logs():
    """Get journalctl output from bodycam RX services."""
    lines = request.args.get('lines', 100, type=int)
    if not IS_LINUX:
        return jsonify({"output": "[Mock] No journal on Windows"})
    try:
        result = subprocess.run(
            f"journalctl -u diode-bodycam-udp-rx1 -u diode-bodycam-udp-rx2 --no-pager --output=short -n {lines}",
            shell=True, capture_output=True, text=True, timeout=10
        )
        return jsonify({"output": result.stdout or result.stderr or "No logs"})
    except Exception as e:
        return jsonify({"output": f"Error: {e}"})


@app.route('/api/syslog/logs', methods=['GET'])
@login_required
def syslog_logs():
    """Get journalctl output from syslog RX service."""
    lines = request.args.get('lines', 100, type=int)
    if not IS_LINUX:
        return jsonify({"output": "[Mock] No journal on Windows"})
    try:
        result = subprocess.run(
            f"journalctl -u diode-syslog-rx --no-pager --output=short -n {lines}",
            shell=True, capture_output=True, text=True, timeout=10
        )
        return jsonify({"output": result.stdout or result.stderr or "No logs"})
    except Exception as e:
        return jsonify({"output": f"Error: {e}"})


@app.route('/api/snmptrap/logs', methods=['GET'])
@login_required
def snmptrap_logs():
    """Get journalctl output from SNMP trap RX service."""
    lines = request.args.get('lines', 100, type=int)
    if not IS_LINUX:
        return jsonify({"output": "[Mock] No journal on Windows"})
    try:
        result = subprocess.run(
            f"journalctl -u diode-snmptrap-rx --no-pager --output=short -n {lines}",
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
        if log_type == 'receive_logs':
            conn.execute("DELETE FROM transfer_logs")
            conn.commit()
            conn.close()
            return jsonify({"success": True, "message": "Đã xóa nhật ký nhận file"})
        elif log_type == 'push_logs':
            conn.execute("DELETE FROM push_logs")
            conn.commit()
            conn.close()
            return jsonify({"success": True, "message": "Đã xóa nhật ký đẩy file"})

        conn.close()

        # Journal-based logs
        unit_map = {
            'video_logs': 'diode-bodycam-udp-rx1 -u diode-bodycam-udp-rx2',
            'syslog_logs': 'diode-syslog-rx',
            'snmptrap_logs': 'diode-snmptrap-rx',
        }
        if log_type in unit_map and IS_LINUX:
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
    logger.info("RX Database initialized.")
    logger.info("Starting BMC iNET-11A RX Web on port 5000...")
    app.run(host='0.0.0.0', port=5000, debug=False)
