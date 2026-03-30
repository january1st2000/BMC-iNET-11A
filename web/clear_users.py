import sqlite3
c = sqlite3.connect("/home/bmc/core/data-diode/web/diode.db")
c.execute("DELETE FROM diode_users")
c.commit()
print("DB users cleared")
