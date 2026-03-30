"""
BMC iNET-11A Data Diode – RX Database Helper
Uses the same DB as inet_receive for transfer logs,
plus admin_users for web authentication.
"""
import os
import sqlite3
import hashlib

DB_PATH = '/var/log/inet_receive_logs.db'


def get_db():
    """Get a database connection with Row factory."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def hash_password(password: str) -> str:
    """Hash a password with SHA-256."""
    return hashlib.sha256(password.encode()).hexdigest()


def init_db():
    """Initialize admin_users table (transfer_logs created by inet_receive)."""
    conn = get_db()

    # Admin users table for web login
    conn.execute('''
        CREATE TABLE IF NOT EXISTS admin_users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            must_change_password INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    # Ensure transfer_logs table exists (in case web starts before inet_receive)
    conn.execute('''
        CREATE TABLE IF NOT EXISTS transfer_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            filename TEXT NOT NULL,
            filesize INTEGER,
            status TEXT
        )
    ''')

    # Create default admin user if not exists
    existing = conn.execute(
        "SELECT id FROM admin_users WHERE username = 'admin'"
    ).fetchone()
    if not existing:
        conn.execute(
            "INSERT INTO admin_users (username, password_hash, must_change_password) VALUES (?, ?, 1)",
            ('admin', hash_password('admin'))
        )

    conn.commit()
    conn.close()
