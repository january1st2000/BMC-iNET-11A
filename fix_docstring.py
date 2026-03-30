"""Pull missing service files from TX and RX devices."""
import subprocess, os

DEST = r'd:\Projects\iNET-11A\Core\BMC-iNET-11A\systemd\system'

TX_FILES = [
    'diode-bodycam-udp-tx1.service',
    'diode-bodycam-udp-tx2.service',
    'diode-syslog-tx.service',
    'diode-snmptrap-tx.service',
    'diode-srt-tx.service',
    'diode-web.service',
]

RX_FILES = [
    'diode-bodycam-udp-rx1.service',
    'diode-bodycam-udp-rx2.service',
    'diode-syslog-rx.service',
    'diode-snmptrap-rx.service',
    'diode-web-rx.service',
    'diode-push.service',
    'diode-receive.service',
]

# Use SSH to cat files (avoids multiple password prompts)
def pull_files(host, files, prefix=''):
    cmd = f'ssh bmc@{host} "' + ' && '.join(
        f'echo "===FILE:{f}===" && cat /etc/systemd/system/{f}'
        for f in files
    ) + '"'
    print(f"Pulling from {host}...")
    result = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    content = result.stdout
    
    for f in files:
        marker = f'===FILE:{f}==='
        idx = content.find(marker)
        if idx == -1:
            print(f'  SKIP: {f} (not found)')
            continue
        next_marker = content.find('===FILE:', idx + len(marker))
        if next_marker == -1:
            file_content = content[idx + len(marker):].strip()
        else:
            file_content = content[idx + len(marker):next_marker].strip()
        
        dest_path = os.path.join(DEST, f)
        if not os.path.exists(dest_path):
            with open(dest_path, 'w', encoding='utf-8', newline='\n') as fh:
                fh.write(file_content + '\n')
            print(f'  SAVED: {f}')
        else:
            print(f'  EXISTS: {f}')

pull_files('192.168.1.36', TX_FILES)
pull_files('192.168.1.39', RX_FILES)
print("Done!")
