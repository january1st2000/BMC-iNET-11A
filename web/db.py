"""
SQLite database helper – auto-creates tables on first run.
"""
import sqlite3
import hashlib
import os

DB_PATH = os.environ.get('DIODE_DB_PATH', os.path.join(os.path.dirname(__file__), 'diode.db'))


def get_db():
    """Get a new database connection."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def hash_password(password: str) -> str:
    """Hash password with SHA-256 + salt."""
    salt = "bmc_diode_salt_2026"
    return hashlib.sha256(f"{salt}{password}".encode()).hexdigest()


def init_db():
    """Create all tables if they don't exist, seed default admin."""
    conn = get_db()
    cursor = conn.cursor()

    cursor.executescript('''
        CREATE TABLE IF NOT EXISTS admin_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            must_change_password INTEGER DEFAULT 1,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS diode_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            home_dir TEXT NOT NULL,
            service_type TEXT DEFAULT 'ftp',
            is_active INTEGER DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS server_config (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            config_key TEXT UNIQUE NOT NULL,
            config_value TEXT NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS send_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            duration_seconds REAL,
            filename TEXT NOT NULL,
            filesize INTEGER,
            status TEXT NOT NULL
        );
    ''')

    # Migration: add service_type column if upgrading from old schema
    try:
        cursor.execute("SELECT service_type FROM diode_users LIMIT 1")
    except sqlite3.OperationalError:
        cursor.execute("ALTER TABLE diode_users ADD COLUMN service_type TEXT DEFAULT 'ftp'")

    # Seed default admin if not exists
    existing = cursor.execute(
        "SELECT id FROM admin_users WHERE username = ?", ("admin",)
    ).fetchone()
    if not existing:
        cursor.execute(
            "INSERT INTO admin_users (username, password_hash, must_change_password) VALUES (?, ?, 1)",
            ("admin", hash_password("admin"))
        )

    # Seed default server config if not exists
    defaults = {
        'ftp_host': '',
        'ftp_port': '22',
        'ftp_user': '',
        'ftp_password': '',
        'ftp_protocol': 'ftp',         # 'ftp' or 'sftp'
        'ftp_auth_mode': 'password',   # 'password' or 'key'
        'ftp_ssh_key_path': '/home/bmc/.ssh/rx_to_server_key',
        'remote_dir': '/data/',
        'tcp_listen_port': '8888',
        'tcp_target_ip': '192.168.2.72',
        'tcp_target_port': '8888',
        'udp_listen_port': '1234',
        'udp_target_ip': '192.168.2.72',
        'udp_target_port': '1234',
    }
    for key, value in defaults.items():
        existing = cursor.execute(
            "SELECT id FROM server_config WHERE config_key = ?", (key,)
        ).fetchone()
        if not existing:
            cursor.execute(
                "INSERT INTO server_config (config_key, config_value) VALUES (?, ?)",
                (key, value)
            )

    conn.commit()
    conn.close()
