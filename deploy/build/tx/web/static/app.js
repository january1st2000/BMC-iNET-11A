/* ============================================================================
   BMC iNET-11A – Frontend Application Logic
   ============================================================================ */

const API = {
    async request(method, url, body = null) {
        const opts = { method, headers: { 'Content-Type': 'application/json' } };
        if (body) opts.body = JSON.stringify(body);
        const res = await fetch(url, opts);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Request failed');
        return data;
    },
    get: (url) => API.request('GET', url),
    post: (url, body) => API.request('POST', url, body),
    put: (url, body) => API.request('PUT', url, body),
    del: (url) => API.request('DELETE', url),
};

// ============================================================================
// Toast Notifications
// ============================================================================

function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
}

// ============================================================================
// Auth
// ============================================================================

async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;
    const errorEl = document.getElementById('login-error');

    try {
        const data = await API.post('/api/auth/login', { username, password });
        errorEl.style.display = 'none';
        if (data.must_change_password) {
            showChangePasswordModal(true);
        }
        showDashboard(data.username);
    } catch (err) {
        errorEl.textContent = err.message;
        errorEl.style.display = 'block';
    }
}

async function handleLogout() {
    await API.post('/api/auth/logout');
    showLogin();
}

async function checkAuth() {
    try {
        const data = await API.get('/api/auth/check');
        if (data.authenticated) {
            showDashboard(data.username);
            return;
        }
    } catch (e) { /* not authenticated */ }
    showLogin();
}

function showLogin() {
    document.getElementById('login-page').style.display = 'flex';
    document.getElementById('dashboard').style.display = 'none';
}

function showDashboard(username) {
    document.getElementById('login-page').style.display = 'none';
    document.getElementById('dashboard').style.display = 'block';
    document.getElementById('user-display').textContent = username;
    navigateTo('device');
    startStatusPolling();
}

// ============================================================================
// Change Password Modal
// ============================================================================

function showChangePasswordModal(forced = false) {
    document.getElementById('change-pw-modal').classList.add('show');
    document.getElementById('pw-modal-title').textContent = forced
        ? t('modal_change_pw_forced') : t('modal_change_pw');
}

function closeChangePasswordModal() {
    document.getElementById('change-pw-modal').classList.remove('show');
}

async function handleChangePassword(e) {
    e.preventDefault();
    const current = document.getElementById('current-password').value;
    const newPw = document.getElementById('new-password').value;
    const confirm = document.getElementById('confirm-password').value;

    if (newPw !== confirm) {
        showToast(t('pw_mismatch'), 'error');
        return;
    }

    try {
        await API.post('/api/auth/change-password', {
            current_password: current,
            new_password: newPw,
        });
        showToast(t('pw_changed'));
        closeChangePasswordModal();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ============================================================================
// Navigation – Horizontal Top Nav
// ============================================================================

let currentPage = 'device';
let currentTab = 'dashboard';

function switchTab(tab) {
    currentTab = tab;
    // Update top nav active state
    document.querySelectorAll('.top-nav-item').forEach(el => {
        el.classList.toggle('active', el.dataset.nav === tab);
    });

    // Show/hide config sub-nav
    const subNav = document.getElementById('config-sub-nav');
    subNav.style.display = (tab === 'config') ? 'flex' : 'none';

    // Navigate to appropriate page
    switch (tab) {
        case 'dashboard':
            navigateTo('device');
            break;
        case 'logs':
            navigateTo('file-logs');
            break;
        case 'config':
            navigateTo('services');
            break;
    }
}

function navigateTo(page) {
    currentPage = page;

    // Update sub-nav active state
    document.querySelectorAll('.sub-nav-item').forEach(el => {
        el.classList.toggle('active', el.dataset.page === page);
    });

    // Show page
    document.querySelectorAll('.page').forEach(el => {
        el.classList.toggle('active', el.id === `page-${page}`);
    });

    // Load page data
    switch (page) {
        case 'device': loadDeviceStatus(); break;
        case 'services': loadServices(); break;
        case 'users': loadUsers(); break;
        case 'file-config': loadFileConfig(); break;
        case 'file-logs': loadLogs(); break;
        case 'tcp-config': loadTcpConfig(); break;
        case 'tcp-logs': loadTcpLogs(); break;
        case 'udp-config': loadUdpConfig(); break;
        case 'udp-logs': loadUdpLogs(); break;
        case 'video-config': loadVideoConfig(); break;
        case 'video-logs': loadVideoLogs(); break;
        case 'syslog-config': loadSyslogConfig(); break;
        case 'syslog-logs': loadSyslogLogs(); break;
        case 'snmptrap-config': loadSnmptrapConfig(); break;
        case 'snmptrap-logs': loadSnmptrapLogs(); break;
        case 'qos-config': loadQosConfig(); break;
    }
}

// ============================================================================
// Device Overview – SVG Diagram + Service Panels
// ============================================================================

let statusInterval = null;

function startStatusPolling() {
    if (statusInterval) clearInterval(statusInterval);
    loadDeviceStatus();
    statusInterval = setInterval(() => {
        if (currentPage === 'device') loadDeviceStatus();
    }, 5000);
}

async function loadDeviceStatus() {
    try {
        const data = await API.get('/api/status');
        renderDeviceDiagram(data.services, data.tx_ip || '');
        renderServicePanels(data.services, data.ports || {});
        renderStats(data.stats);
    } catch (e) {
        if (e.message.includes('Authentication')) { showLogin(); }
    }
}

// Service definitions for the panel columns
// IDs MUST match backend MANAGED_SERVICES id values
const SERVICE_DEFS = [
    { id: 'file_transfer', name: 'File Transfer', txPorts: 'FTP:21  SFTP:22  SMB:445  NFS:2049', fixed: true },
    { id: 'tcp_forwarder', name: 'TCP Forwarder', configKey: 'tcp', defaultPort: 8888 },
    { id: 'udp_forwarder', name: 'UDP Forwarder', configKey: 'udp', defaultPort: 1234 },
    { id: 'video_streaming', name: 'Video Stream 1', configKey: 'video1', defaultPort: 46465 },
    { id: 'video_streaming', name: 'Video Stream 2', configKey: 'video2', defaultPort: 46464, sameAs: true },
    { id: 'syslog_forwarder', name: 'SysLog', configKey: 'syslog', defaultPort: 514 },
    { id: 'snmptrap_forwarder', name: 'SNMP Traps', configKey: 'snmptrap', defaultPort: 162 },
];

function renderServicePanels(services, ports) {
    const txContainer = document.getElementById('tx-service-list');
    const rxContainer = document.getElementById('rx-service-list');

    // Map service active states
    const svcMap = {};
    services.forEach(s => { svcMap[s.id] = s.active; });

    let txHtml = '';
    let rxHtml = '';

    SERVICE_DEFS.forEach((def, idx) => {
        const active = svcMap[def.id] !== undefined ? svcMap[def.id] : false;
        const cls = active ? '' : ' disabled';
        const lineColor = active ? 'var(--accent-cyan)' : 'var(--border)';

        // TX column: service name + listen port
        let txDetail = '';
        if (def.fixed) {
            txDetail = def.txPorts;
        } else if (ports[def.configKey] && ports[def.configKey].listen) {
            txDetail = `Port: ${ports[def.configKey].listen}`;
        } else if (def.defaultPort) {
            txDetail = `Port: ${def.defaultPort}`;
        }

        txHtml += `
            <div class="svc-port-row${cls}">
                <div class="svc-port-dot"></div>
                <div class="svc-port-name">${def.name}</div>
                <div class="svc-port-detail">${txDetail}</div>
                <div class="svc-port-line" style="background:${lineColor}"></div>
            </div>`;

        // RX column: service name + destination IP:port
        let rxDetail = '';
        if (def.id === 'file_transfer') {
            const ft = ports.file_transfer || {};
            if (ft.dest_ip) {
                rxDetail = ft.dest_port ? `${ft.dest_ip}:${ft.dest_port}` : ft.dest_ip;
            }
        } else if (ports[def.configKey]) {
            const p = ports[def.configKey];
            if (p.dest_ip) {
                rxDetail = p.dest_port ? `${p.dest_ip}:${p.dest_port}` : p.dest_ip;
            }
        }

        rxHtml += `
            <div class="svc-port-row${cls}">
                <div class="svc-port-line-left" style="background:${lineColor}"></div>
                <div class="svc-port-dot"></div>
                <div class="svc-port-name">${def.name}</div>
                <div class="svc-port-detail">${rxDetail || '—'}</div>
            </div>`;
    });

    txContainer.innerHTML = txHtml;
    rxContainer.innerHTML = rxHtml;
}

function renderDeviceDiagram(services, txIp) {
    const txActive = services.some(s => s.active);
    const container = document.getElementById('device-svg');

    const ledColor = txActive ? '#00e676' : '#3a3f4b';
    const rxLedColor = txActive ? '#448aff' : '#3a3f4b';
    const lineColor = txActive ? '#00d4ff' : '#3a3f4b';
    const diodeFill = txActive ? 'rgba(0,212,255,0.2)' : 'rgba(255,255,255,0.03)';
    const glowFilter = txActive ? 'filter="url(#glow)"' : '';

    container.innerHTML = `
    <svg viewBox="0 0 320 220" width="320" height="220" xmlns="http://www.w3.org/2000/svg" style="max-width:100%">
        <defs>
            <linearGradient id="deviceGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" style="stop-color:#2a2e3a"/>
                <stop offset="100%" style="stop-color:#1a1d28"/>
            </linearGradient>
            <filter id="glow">
                <feGaussianBlur stdDeviation="4" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
        </defs>

        <!-- Device Body -->
        <rect x="10" y="30" width="300" height="140" rx="16" fill="url(#deviceGrad)" stroke="#3a3f4b" stroke-width="1.5"/>
        
        <!-- Brand Label -->
        <text x="160" y="58" text-anchor="middle" font-size="16" font-weight="700" fill="#00d4ff" font-family="Inter,sans-serif">BMC iNET-11A</text>
        <text x="160" y="72" text-anchor="middle" font-size="9" fill="#5e6678" font-family="Inter,sans-serif">${t('diode_label')}</text>

        <!-- RJ45 Input Port -->
        <g transform="translate(35,88)">
            <rect x="0" y="0" width="40" height="45" rx="3" fill="#15171f" stroke="${lineColor}" stroke-width="1.2"/>
            <rect x="8" y="0" width="24" height="7" rx="2" fill="#15171f" stroke="${lineColor}" stroke-width="0.8"/>
            <line x1="10" y1="13" x2="10" y2="24" stroke="${lineColor}" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="15" y1="13" x2="15" y2="24" stroke="${lineColor}" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="20" y1="13" x2="20" y2="24" stroke="${lineColor}" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="25" y1="13" x2="25" y2="24" stroke="${lineColor}" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="30" y1="13" x2="30" y2="24" stroke="${lineColor}" stroke-width="1.5" stroke-linecap="round"/>
            <circle cx="20" cy="0" r="4" fill="${ledColor}" ${txActive ? glowFilter : ''}/>
        </g>
        <text x="55" y="148" text-anchor="middle" font-size="9" fill="#9199a8" font-family="Inter,sans-serif">${t('input_label')}</text>
        <text x="55" y="160" text-anchor="middle" font-size="8" fill="#00d4ff" font-family="Consolas,monospace">${txIp || '—'}</text>

        <!-- RJ45 Output Port -->
        <g transform="translate(245,88)">
            <rect x="0" y="0" width="40" height="45" rx="3" fill="#15171f" stroke="${lineColor}" stroke-width="1.2"/>
            <rect x="8" y="0" width="24" height="7" rx="2" fill="#15171f" stroke="${lineColor}" stroke-width="0.8"/>
            <line x1="10" y1="13" x2="10" y2="24" stroke="${lineColor}" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="15" y1="13" x2="15" y2="24" stroke="${lineColor}" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="20" y1="13" x2="20" y2="24" stroke="${lineColor}" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="25" y1="13" x2="25" y2="24" stroke="${lineColor}" stroke-width="1.5" stroke-linecap="round"/>
            <line x1="30" y1="13" x2="30" y2="24" stroke="${lineColor}" stroke-width="1.5" stroke-linecap="round"/>
            <circle cx="20" cy="0" r="4" fill="${rxLedColor}" ${txActive ? glowFilter : ''}/>
        </g>
        <text x="265" y="148" text-anchor="middle" font-size="9" fill="#9199a8" font-family="Inter,sans-serif">${t('output_label')}</text>
        <text x="265" y="160" text-anchor="middle" font-size="8" fill="#448aff" font-family="Consolas,monospace">DHCP</text>

        <!-- Connection Lines -->
        <line x1="75" y1="112" x2="130" y2="112" stroke="${lineColor}" stroke-width="2.5"/>
        <line x1="190" y1="112" x2="245" y2="112" stroke="${lineColor}" stroke-width="2.5"/>

        <!-- Diode Symbol -->
        <circle cx="160" cy="112" r="28" fill="rgba(15,17,23,0.9)" stroke="${lineColor}" stroke-width="2" ${txActive ? glowFilter : ''}/>
        <polygon points="147,98 175,112 147,126" fill="${diodeFill}" stroke="${lineColor}" stroke-width="2"/>
        <line x1="175" y1="98" x2="175" y2="126" stroke="${lineColor}" stroke-width="2.5"/>

        <!-- Status text -->
        <text x="160" y="195" text-anchor="middle" font-size="11" fill="${txActive ? '#00e676' : '#5e6678'}" font-family="Inter,sans-serif">
            ${txActive ? t('transmitting') : t('ready')}
        </text>
    </svg>`;
}

function renderStats(stats) {
    document.getElementById('stat-files-today').textContent = stats.files_today;
    document.getElementById('stat-bytes-today').textContent = formatSize(stats.bytes_today);
    document.getElementById('stat-total-files').textContent = stats.total_files;
}

// ============================================================================
// Services Page
// ============================================================================

async function loadServices() {
    try {
        const services = await API.get('/api/services');
        const container = document.getElementById('services-list');

        // Group services
        const protocol = services.filter(s => s.group === 'protocol');
        const video = services.filter(s => s.group === 'video');
        const monitoring = services.filter(s => s.group === 'monitoring');

        function renderGroup(title, items) {
            const header = `<div class="service-group-header">${title}</div>`;
            const rows = items.map(s => {
                const svcName = SVC_NAME_KEYS[s.id] ? t(SVC_NAME_KEYS[s.id]) : s.name;
                return `
                <div class="service-row">
                    <div class="service-info">
                        <span class="status-dot ${s.active ? 'active' : 'inactive'}"></span>
                        <div>
                            <div class="service-name">${svcName}</div>
                            <div class="service-unit">${s.unit}</div>
                        </div>
                    </div>
                    <div class="service-actions">
                        <span class="toggle-label" style="color:${s.active ? 'var(--text-muted)' : 'var(--accent-red)'}">${t('label_disable')}</span>
                        <label class="toggle-switch">
                            <input type="checkbox" ${s.active ? 'checked' : ''} onchange="doServiceToggle('${s.id}', this.checked)">
                            <span class="toggle-slider"></span>
                        </label>
                        <span class="toggle-label" style="color:${s.active ? 'var(--accent-green)' : 'var(--text-muted)'}">${t('label_enable')}</span>
                    </div>
                </div>`;
            }).join('');
            return header + rows;
        }

        let html = renderGroup(t('group_protocol'), protocol);
        if (video.length) html += renderGroup(t('group_video'), video);
        if (monitoring.length) html += renderGroup(t('group_monitoring'), monitoring);
        container.innerHTML = html;

        // Update sidebar visibility based on service states
        updateSidebarVisibility(services);
    } catch (e) {
        showToast(e.message, 'error');
    }
}

// Map service IDs to sidebar group names
const SVC_GROUP_MAP = {
    file_transfer: 'file',
    tcp_forwarder: 'tcp',
    udp_forwarder: 'udp',
    video_streaming: 'video',
    syslog_forwarder: 'syslog',
    snmptrap_forwarder: 'snmptrap',
};

function updateSidebarVisibility(services) {
    for (const [svcId, groupName] of Object.entries(SVC_GROUP_MAP)) {
        const svc = services.find(s => s.id === svcId);
        const visible = svc ? svc.active : false;
        document.querySelectorAll(`[data-svc-group="${groupName}"]`).forEach(el => {
            el.style.display = visible ? '' : 'none';
        });
    }
    // If current page belongs to a hidden group, navigate to services
    const currentGroupEl = document.querySelector(`.nav-item[data-page="${currentPage}"]`);
    if (currentGroupEl && currentGroupEl.style.display === 'none') {
        navigateTo('services');
    }
}

async function doServiceToggle(serviceId, enabled) {
    const action = enabled ? 'set_enabled' : 'set_disabled';
    try {
        await API.post(`/api/services/${serviceId}/${action}`);
        showToast(enabled ? t('service_enabled') : t('service_disabled'));
        loadServices();
    } catch (e) {
        showToast(e.message, 'error');
        loadServices(); // revert toggle
    }
}

// ============================================================================
// Users Page
// ============================================================================

async function loadUsers() {
    try {
        const users = await API.get('/api/users');
        const tbody = document.getElementById('users-tbody');
        if (users.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted)">${t('no_users')}</td></tr>`;
            return;
        }
        const svcLabels = { ftp: 'FTP', sftp: 'sFTP', samba: 'Samba', nfs: 'NFS' };
        const svcColors = { ftp: 'badge-success', sftp: 'badge-info', samba: 'badge-warning', nfs: 'badge-purple' };
        tbody.innerHTML = users.map(u => `
            <tr>
                <td>${u.username}</td>
                <td><span class="badge ${svcColors[u.service_type] || 'badge-success'}">${svcLabels[u.service_type] || u.service_type}</span></td>
                <td class="mono" style="display:none">${u.home_dir}</td>
                <td>${new Date(u.created_at).toLocaleDateString(currentLang === 'vi' ? 'vi-VN' : 'en-US')}</td>
                <td>
                    <button class="btn btn-danger btn-sm" onclick="deleteUser(${u.id}, '${u.username}')">${t('btn_delete')}</button>
                </td>
            </tr>
        `).join('');
    } catch (e) {
        showToast(e.message, 'error');
    }
}

function showAddUserModal() {
    document.getElementById('add-user-modal').classList.add('show');
    document.getElementById('new-username').value = '';
    document.getElementById('new-user-password').value = '';
}

function closeAddUserModal() {
    document.getElementById('add-user-modal').classList.remove('show');
}

async function handleAddUser(e) {
    e.preventDefault();
    const username = document.getElementById('new-username').value.trim();
    const password = document.getElementById('new-user-password').value;
    const service_type = document.querySelector('input[name="service_type"]:checked').value;

    try {
        await API.post('/api/users', { username, password, service_type });
        showToast(t('user_created', {name: username, type: service_type.toUpperCase()}));
        closeAddUserModal();
        loadUsers();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

let pendingDeleteUserId = null;
let pendingDeleteUsername = null;

function deleteUser(id, username) {
    pendingDeleteUserId = id;
    pendingDeleteUsername = username;
    document.getElementById('delete-user-name').textContent = username;
    document.getElementById('delete-admin-password').value = '';
    document.getElementById('delete-user-modal').classList.add('show');
}

function closeDeleteUserModal() {
    document.getElementById('delete-user-modal').classList.remove('show');
    pendingDeleteUserId = null;
    pendingDeleteUsername = null;
}

async function handleConfirmDelete(e) {
    e.preventDefault();
    const password = document.getElementById('delete-admin-password').value;
    if (!password) {
        showToast(t('enter_admin_pw'), 'error');
        return;
    }

    try {
        await API.post(`/api/users/${pendingDeleteUserId}/delete`, { admin_password: password });
        showToast(t('user_deleted', {name: pendingDeleteUsername}));
        closeDeleteUserModal();
        loadUsers();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

// ============================================================================

async function loadFileConfig() {
    try {
        const config = await API.get('/api/config/server');
        document.getElementById('cfg-ftp-host').value = config.ftp_host || '';
        document.getElementById('cfg-ftp-port').value = config.ftp_port || '';
        document.getElementById('cfg-ftp-user').value = config.ftp_user || '';
        document.getElementById('cfg-ftp-password').value = config.ftp_password || '';
        document.getElementById('cfg-ftp-ssh-key').value = config.ftp_ssh_key_path || '';
        document.getElementById('cfg-remote-dir').value = config.remote_dir || '';
        const proto = config.ftp_protocol || 'ftp';
        document.querySelectorAll('input[name="ftp-protocol"]').forEach(r => {
            r.checked = (r.value === proto);
        });
        const mode = config.ftp_auth_mode || 'password';
        document.querySelectorAll('input[name="auth-mode"]').forEach(r => {
            r.checked = (r.value === mode);
        });
        toggleProtocol();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function loadTcpConfig() {
    try {
        const config = await API.get('/api/config/server');
        document.getElementById('cfg-tcp-listen-port').value = config.tcp_listen_port || '8888';
        document.getElementById('cfg-tcp-target-ip').value = config.tcp_target_ip || '';
        document.getElementById('cfg-tcp-target-port').value = config.tcp_target_port || '8888';
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function loadUdpConfig() {
    try {
        const config = await API.get('/api/config/server');
        document.getElementById('cfg-udp-listen-port').value = config.udp_listen_port || '1234';
        document.getElementById('cfg-udp-target-ip').value = config.udp_target_ip || '';
        document.getElementById('cfg-udp-target-port').value = config.udp_target_port || '1234';
    } catch (e) {
        showToast(e.message, 'error');
    }
}

function toggleProtocol() {
    const proto = document.querySelector('input[name="ftp-protocol"]:checked')?.value || 'ftp';
    const sftpFields = document.getElementById('sftp-only-fields');
    sftpFields.style.display = proto === 'sftp' ? 'block' : 'none';
    if (proto === 'ftp') {
        document.getElementById('auth-password-fields').style.display = 'block';
    } else {
        toggleAuthMode();
    }
}

function toggleAuthMode() {
    const mode = document.querySelector('input[name="auth-mode"]:checked')?.value || 'password';
    document.getElementById('auth-password-fields').style.display = mode === 'password' ? 'block' : 'none';
    document.getElementById('auth-key-fields').style.display = mode === 'key' ? 'block' : 'none';
}

async function handleSaveFileConfig(e) {
    e.preventDefault();
    const protocol = document.querySelector('input[name="ftp-protocol"]:checked')?.value || 'ftp';
    const authMode = document.querySelector('input[name="auth-mode"]:checked')?.value || 'password';
    const config = {
        ftp_host: document.getElementById('cfg-ftp-host').value,
        ftp_port: document.getElementById('cfg-ftp-port').value,
        ftp_user: document.getElementById('cfg-ftp-user').value,
        ftp_password: document.getElementById('cfg-ftp-password').value,
        ftp_protocol: protocol,
        ftp_auth_mode: authMode,
        ftp_ssh_key_path: document.getElementById('cfg-ftp-ssh-key').value,
        remote_dir: document.getElementById('cfg-remote-dir').value,
    };
    try {
        await API.put('/api/config/server', config);
        showToast(t('config_saved'));
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function handleSaveTcpConfig(e) {
    e.preventDefault();
    const config = {
        tcp_listen_port: document.getElementById('cfg-tcp-listen-port').value,
        tcp_target_ip: document.getElementById('cfg-tcp-target-ip').value,
        tcp_target_port: document.getElementById('cfg-tcp-target-port').value,
    };
    try {
        await API.put('/api/config/server', config);
        showToast(t('config_saved'));
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function handleSaveUdpConfig(e) {
    e.preventDefault();
    const config = {
        udp_listen_port: document.getElementById('cfg-udp-listen-port').value,
        udp_target_ip: document.getElementById('cfg-udp-target-ip').value,
        udp_target_port: document.getElementById('cfg-udp-target-port').value,
    };
    try {
        await API.put('/api/config/server', config);
        showToast(t('config_saved'));
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function handleSaveVideoConfig(e) {
    e.preventDefault();
    const config = {
        video_listen_port1: document.getElementById('cfg-video-port1').value,
        video_listen_port2: document.getElementById('cfg-video-port2').value,
        video_dest_ip: document.getElementById('cfg-video-dest-ip').value,
        video_dest_port1: document.getElementById('cfg-video-dest-port1').value,
        video_dest_port2: document.getElementById('cfg-video-dest-port2').value,
    };
    try {
        await API.put('/api/config/server', config);
        showToast(t('config_saved'));
    } catch (e) {
        showToast(e.message, 'error');
    }
}

// ============================================================================
// Transfer Logs
// ============================================================================

let logsPage = 1;

async function loadLogs(page = 1) {
    logsPage = page;
    const status = document.getElementById('filter-status')?.value || '';
    const date = document.getElementById('filter-date')?.value || '';
    const filename = document.getElementById('filter-filename')?.value || '';
    const filetype = document.getElementById('filter-filetype')?.value || '';
    const params = new URLSearchParams({ page, per_page: 15 });
    if (status) params.set('status', status);
    if (date) params.set('date', date);
    if (filename) params.set('filename', filename);
    if (filetype) params.set('filetype', filetype);

    try {
        const data = await API.get(`/api/logs?${params}`);
        const tbody = document.getElementById('logs-tbody');

        if (data.logs.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted)">${t('no_records')}</td></tr>`;
        } else {
            tbody.innerHTML = data.logs.map(l => `
                <tr>
                    <td>${l.timestamp || '-'}</td>
                    <td style="max-width:300px;overflow:hidden;text-overflow:ellipsis">${l.filename}</td>
                    <td class="mono">${formatSize(l.filesize)}</td>
                    <td>${formatDuration(l.duration_seconds)}</td>
                    <td><span class="badge ${l.status === 'SUCCESS' ? 'badge-success' : 'badge-error'}">${l.status}</span></td>
                </tr>
            `).join('');
        }

        // Pagination
        const pagEl = document.getElementById('logs-pagination');
        if (data.total_pages > 1) {
            let html = '';
            if (page > 1) html += `<button class="page-btn" onclick="loadLogs(${page - 1})">◀</button>`;
            for (let i = 1; i <= data.total_pages; i++) {
                if (i === page) {
                    html += `<button class="page-btn active">${i}</button>`;
                } else if (Math.abs(i - page) <= 2 || i === 1 || i === data.total_pages) {
                    html += `<button class="page-btn" onclick="loadLogs(${i})">${i}</button>`;
                } else if (Math.abs(i - page) === 3) {
                    html += `<span class="page-info">...</span>`;
                }
            }
            if (page < data.total_pages) html += `<button class="page-btn" onclick="loadLogs(${page + 1})">▶</button>`;
            pagEl.innerHTML = html;
        } else {
            pagEl.innerHTML = '';
        }
    } catch (e) {
        showToast(e.message, 'error');
    }
}

// ============================================================================
// Helpers
// ============================================================================

function formatSize(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    let size = bytes;
    while (size >= 1024 && i < units.length - 1) { size /= 1024; i++; }
    return `${size.toFixed(i > 0 ? 1 : 0)} ${units[i]}`;
}

function formatDuration(sec) {
    if (!sec) return '-';
    if (sec < 1) return `${(sec * 1000).toFixed(0)}ms`;
    if (sec < 60) return `${sec.toFixed(1)}s`;
    return `${Math.floor(sec / 60)}m ${Math.floor(sec % 60)}s`;
}

// ============================================================================
// Video Streaming
// ============================================================================

async function loadVideoConfig() {
    try {
        // Load service status
        const services = await API.get('/api/services');
        const vs = services.find(s => s.id === 'video_streaming');
        const statusEl = document.getElementById('video-service-status');
        if (vs) {
            const svcName = SVC_NAME_KEYS[vs.id] ? t(SVC_NAME_KEYS[vs.id]) : vs.name;
            statusEl.innerHTML = `
                <div class="service-row" style="border:none;padding:0">
                    <div class="service-info">
                        <span class="status-dot ${vs.active ? 'active' : 'inactive'}"></span>
                        <div>
                            <div class="service-name">${svcName}</div>
                            <div class="service-unit">${vs.unit}</div>
                        </div>
                    </div>
                    <div class="service-actions">
                        <span class="toggle-label" style="color:${vs.active ? 'var(--text-muted)' : 'var(--accent-red)'}">${t('label_disable')}</span>
                        <label class="toggle-switch">
                            <input type="checkbox" ${vs.active ? 'checked' : ''} onchange="doServiceToggle('video_streaming', this.checked); setTimeout(loadVideoConfig, 1000)">
                            <span class="toggle-slider"></span>
                        </label>
                        <span class="toggle-label" style="color:${vs.active ? 'var(--accent-green)' : 'var(--text-muted)'}">${t('label_enable')}</span>
                    </div>
                </div>`;
        }

        // Load config form fields
        const config = await API.get('/api/config/server');
        document.getElementById('cfg-video-port1').value = config.video_listen_port1 || '46465';
        document.getElementById('cfg-video-port2').value = config.video_listen_port2 || '46464';
        document.getElementById('cfg-video-dest-ip').value = config.video_dest_ip || '';
        document.getElementById('cfg-video-dest-port1').value = config.video_dest_port1 || '46464';
        document.getElementById('cfg-video-dest-port2').value = config.video_dest_port2 || '46465';
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function loadVideoLogs() {
    try {
        const data = await API.get('/api/video/logs?lines=150');
        const el = document.getElementById('video-logs-output');
        el.textContent = data.output || 'No logs';
        el.scrollTop = el.scrollHeight;
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function loadTcpLogs() {
    try {
        const data = await API.get('/api/tcp/logs?lines=150');
        const el = document.getElementById('tcp-logs-output');
        el.textContent = data.output || 'No logs';
        el.scrollTop = el.scrollHeight;
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function loadUdpLogs() {
    try {
        const data = await API.get('/api/udp/logs?lines=150');
        const el = document.getElementById('udp-logs-output');
        el.textContent = data.output || 'No logs';
        el.scrollTop = el.scrollHeight;
    } catch (e) {
        showToast(e.message, 'error');
    }
}

// ============================================================================
// SysLog & SNMP Traps (Monitoring)
// ============================================================================

async function loadSyslogConfig() {
    try {
        const config = await API.get('/api/config/server');
        document.getElementById('cfg-syslog-listen-port').value = config.syslog_listen_port || '514';
        document.getElementById('cfg-syslog-dest-ip').value = config.syslog_dest_ip || '';
        document.getElementById('cfg-syslog-dest-port').value = config.syslog_dest_port || '514';
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function handleSaveSyslogConfig(e) {
    e.preventDefault();
    const config = {
        syslog_listen_port: document.getElementById('cfg-syslog-listen-port').value,
        syslog_dest_ip: document.getElementById('cfg-syslog-dest-ip').value,
        syslog_dest_port: document.getElementById('cfg-syslog-dest-port').value,
    };
    try {
        await API.put('/api/config/server', config);
        showToast(t('config_saved'));
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function loadSyslogLogs() {
    try {
        const data = await API.get('/api/syslog/logs?lines=150');
        const el = document.getElementById('syslog-logs-output');
        el.textContent = data.output || 'No logs';
        el.scrollTop = el.scrollHeight;
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function loadSnmptrapConfig() {
    try {
        const config = await API.get('/api/config/server');
        document.getElementById('cfg-snmptrap-listen-port').value = config.snmptrap_listen_port || '162';
        document.getElementById('cfg-snmptrap-dest-ip').value = config.snmptrap_dest_ip || '';
        document.getElementById('cfg-snmptrap-dest-port').value = config.snmptrap_dest_port || '162';
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function handleSaveSnmptrapConfig(e) {
    e.preventDefault();
    const config = {
        snmptrap_listen_port: document.getElementById('cfg-snmptrap-listen-port').value,
        snmptrap_dest_ip: document.getElementById('cfg-snmptrap-dest-ip').value,
        snmptrap_dest_port: document.getElementById('cfg-snmptrap-dest-port').value,
    };
    try {
        await API.put('/api/config/server', config);
        showToast(t('config_saved'));
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function loadSnmptrapLogs() {
    try {
        const data = await API.get('/api/snmptrap/logs?lines=150');
        const el = document.getElementById('snmptrap-logs-output');
        el.textContent = data.output || 'No logs';
        el.scrollTop = el.scrollHeight;
    } catch (e) {
        showToast(e.message, 'error');
    }
}

// ============================================================================
// QoS Bandwidth Management
// ============================================================================

const QOS_COLORS = {
    file:   '#00d4ff',
    tcp:    '#00e676',
    video:  '#ff9100',
    syslog: '#448aff',
    snmp:   '#e040fb',
};
const QOS_LABELS = { file: 'File Transfer', tcp: 'TCP Forwarder', video: 'Video Stream', syslog: 'SysLog', snmp: 'SNMP Traps' };

async function loadQosConfig() {
    try {
        const cfg = await API.get('/api/qos');
        document.getElementById('qos-enabled').checked = cfg.qos_enabled === 'true';
        document.getElementById('qos-file').value = cfg.qos_file_pct || 30;
        document.getElementById('qos-tcp').value = cfg.qos_tcp_pct || 40;
        document.getElementById('qos-video').value = cfg.qos_video_pct || 10;
        document.getElementById('qos-syslog').value = cfg.qos_syslog_pct || 15;
        document.getElementById('qos-snmp').value = cfg.qos_snmp_pct || 5;
        syncQosSliders();
    } catch (e) {
        showToast(e.message, 'error');
    }
}

function syncQosSliders() {
    const ids = ['file', 'tcp', 'video', 'syslog', 'snmp'];
    const vals = {};
    let total = 0;
    ids.forEach(id => {
        const v = parseInt(document.getElementById(`qos-${id}`).value);
        vals[id] = v;
        total += v;
        document.getElementById(`qos-${id}-pct`).textContent = `${v}%`;
    });
    const totalEl = document.getElementById('qos-total');
    const statusEl = document.getElementById('qos-total-status');
    totalEl.textContent = `${total}%`;
    if (total === 100) {
        totalEl.style.color = 'var(--accent-green)';
        statusEl.textContent = '✓';
        statusEl.className = 'qos-total-ok';
    } else {
        totalEl.style.color = '#ff5252';
        statusEl.textContent = `(${total > 100 ? '+' : ''}${total - 100})`;
        statusEl.className = 'qos-total-err';
    }
    drawQosPie(vals);
}

function drawQosPie(vals) {
    const svg = document.getElementById('qos-pie');
    const legend = document.getElementById('qos-legend');
    if (!svg) return;
    const cx = 110, cy = 110, r = 90;
    const keys = ['file', 'tcp', 'video', 'syslog', 'snmp'];
    let paths = '';
    let legendHtml = '';
    let cumAngle = -90; // start from top
    keys.forEach(k => {
        const pct = vals[k] || 0;
        if (pct <= 0) return;
        const angle = pct / 100 * 360;
        const startRad = cumAngle * Math.PI / 180;
        const endRad = (cumAngle + angle) * Math.PI / 180;
        const x1 = cx + r * Math.cos(startRad);
        const y1 = cy + r * Math.sin(startRad);
        const x2 = cx + r * Math.cos(endRad);
        const y2 = cy + r * Math.sin(endRad);
        const large = angle > 180 ? 1 : 0;
        paths += `<path d="M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z" fill="${QOS_COLORS[k]}" opacity="0.85" stroke="var(--bg-body)" stroke-width="2"/>`;
        // Label
        const midRad = (cumAngle + angle / 2) * Math.PI / 180;
        const lx = cx + (r * 0.6) * Math.cos(midRad);
        const ly = cy + (r * 0.6) * Math.sin(midRad);
        if (pct >= 5) {
            paths += `<text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle" font-size="11" font-weight="700" fill="#fff" font-family="Consolas,monospace">${pct}%</text>`;
        }
        cumAngle += angle;
        legendHtml += `<div class="qos-legend-item"><div class="qos-legend-dot" style="background:${QOS_COLORS[k]}"></div>${QOS_LABELS[k]}</div>`;
    });
    svg.innerHTML = paths;
    legend.innerHTML = legendHtml;
}

async function handleSaveQosConfig() {
    const ids = ['file', 'tcp', 'video', 'syslog', 'snmp'];
    let total = 0;
    const data = { qos_enabled: document.getElementById('qos-enabled').checked ? 'true' : 'false' };
    ids.forEach(id => {
        const v = parseInt(document.getElementById(`qos-${id}`).value);
        data[`qos_${id}_pct`] = v;
        total += v;
    });
    if (total !== 100) {
        showToast(t('qos_total_error') || 'Tổng phải bằng 100%', 'error');
        return;
    }
    try {
        await API.put('/api/qos', data);
        showToast(t('config_saved'));
    } catch (e) {
        showToast(e.message, 'error');
    }
}

async function handleQosToggle(enabled) {
    try {
        await API.post('/api/qos/toggle', { enabled });
        showToast(enabled ? (t('qos_enabled_msg') || 'QoS đã bật') : (t('qos_disabled_msg') || 'QoS đã tắt'));
    } catch (e) {
        showToast(e.message, 'error');
        document.getElementById('qos-enabled').checked = !enabled;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    // Apply saved language
    applyTranslations();
    // Sync login language selector
    const loginLangSel = document.getElementById('lang-select-login');
    if (loginLangSel) loginLangSel.value = currentLang;

    // Navigation
    document.querySelectorAll('.nav-item').forEach(el => {
        el.addEventListener('click', () => navigateTo(el.dataset.page));
    });

    // Auth check
    checkAuth();

    // Initial sidebar visibility (fetch services in background)
    initSidebarVisibility();
});

async function initSidebarVisibility() {
    try {
        const services = await API.get('/api/services');
        updateSidebarVisibility(services);
    } catch (e) {
        // Silently fail — user may not be logged in yet
    }
}

// ============================================================================
// Clear Logs (with password modal)
// ============================================================================

let _clearLogType = '';
let _clearReloadFn = null;

function clearLogs(logType, reloadFn) {
    _clearLogType = logType;
    _clearReloadFn = reloadFn;
    document.getElementById('clear-logs-password').value = '';
    document.getElementById('clear-logs-modal').style.display = 'flex';
}

function closeClearModal() {
    document.getElementById('clear-logs-modal').style.display = 'none';
}

function confirmClearLogs() {
    const password = document.getElementById('clear-logs-password').value;
    if (!password) return;
    closeClearModal();
    API.post('/api/clear-logs', { type: _clearLogType, password })
        .then(data => {
            showToast(data.message || t('clear_logs_success'));
            if (_clearReloadFn) _clearReloadFn();
        })
        .catch(err => {
            showToast(err.message || t('clear_logs_error'), 'error');
        });
}
