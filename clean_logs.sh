#!/bin/bash
python3 << 'EOF'
import sqlite3
c = sqlite3.connect("/home/bmc/core/data-diode/web/diode.db")
before = c.execute("SELECT COUNT(*) FROM send_logs").fetchone()[0]
c.execute("DELETE FROM send_logs")
c.commit()
print(f"TX cleared: {before} records")
c.close()
EOF
