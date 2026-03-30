#!/bin/bash
sudo python3 -c "
import sqlite3
c = sqlite3.connect('/var/log/inet_receive_logs.db')
c.execute(\"DELETE FROM push_logs WHERE status='RETRY'\")
print('Cleaned', c.total_changes, 'RETRY entries')
c.commit()
c.close()
"
sudo systemctl restart diode-web-rx
echo "=== DONE ==="
