// ============================================================================
// BMC iNET-11A – RX Monitor Dashboard (app.js)
// Matches TX layout pattern: topbar + sidebar nav + content pages
// ============================================================================

const API = {
    async get(url) {
        const res = await fetch(url);
        if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || res.statusText); }
        return res.json();
    },
    async post(url, body) {
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.error || res.statusText); }
        return res.json();
    }
};

// ============================================================================
// Toast
// ============================================================================

function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast show ${type}`;
    setTimeout(() => { toast.className = 'toast'; }, 3000);
}

// ============================================================================
// Auth
// ============================================================================

async function checkAuth() {
    try {
        const data = await API.get('/api/auth/check');
        if (data.authenticated) {
            document.getElementById('user-display').textContent = data.username;
            showDashboard();
            loadDeviceData();
            loadFileTypes();
        }
    } catch {
        showLogin();
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;
    const errorEl = document.getElementById('login-error');
    errorEl.style.display = 'none';

    try {
        const data = await API.post('/api/auth/login', { username, password });
        if (data.must_change_password) {
            document.getElementById('login-page').style.display = 'none';
            document.getElementById('change-password-modal').style.display = 'flex';
        } else {
            document.getElementById('user-display').textContent = data.username;
            showDashboard();
            loadDeviceData();
            loadFileTypes();
        }
    } catch (err) {
        errorEl.textContent = err.message;
        errorEl.style.display = 'block';
    }
}

async function handleChangePassword(e) {
    e.preventDefault();
    const current = document.getElementById('cp-current').value;
    const newPw = document.getElementById('cp-new').value;
    const confirm = document.getElementById('cp-confirm').value;
    if (newPw !== confirm) { showToast(t('pw_mismatch'), 'error'); return; }
    try {
        await API.post('/api/auth/change-password', { current_password: current, new_password: newPw });
        document.getElementById('change-password-modal').style.display = 'none';
        showToast(t('pw_changed'));
        showDashboard();
        loadDeviceData();
        loadFileTypes();
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function showChangePasswordModal() {
    document.getElementById('change-password-modal').style.display = 'flex';
}

async function handleLogout() {
    await API.post('/api/auth/logout', {});
    showLogin();
}

function showLogin() {
    document.getElementById('login-page').style.display = 'flex';
    document.getElementById('dashboard').style.display = 'none';
}

function showDashboard() {
    document.getElementById('login-page').style.display = 'none';
    document.getElementById('dashboard').style.display = 'block';
}

// ============================================================================
// Page Navigation (TX-style: click on .nav-item[data-page])
// ============================================================================

function showPage(pageName) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const page = document.getElementById(`page-${pageName}`);
    if (page) page.classList.add('active');
    const nav = document.querySelector(`.nav-item[data-page="${pageName}"]`);
    if (nav) nav.classList.add('active');
    if (pageName === 'logs') loadLogs();
    if (pageName === 'push-logs') loadPushLogs();
    if (pageName === 'device') loadDeviceData();
    if (pageName === 'video-logs') loadVideoLogs();
    if (pageName === 'syslog-logs') loadSyslogLogs();
    if (pageName === 'snmptrap-logs') loadSnmptrapLogs();
}

// ============================================================================
// Device Page
// ============================================================================

async function loadDeviceData() {
    try {
        const data = await API.get('/api/status');
        // Stats
        document.getElementById('stat-today').textContent = data.stats.today_files;
        document.getElementById('stat-success').textContent = data.stats.success_files;
        document.getElementById('stat-failed').textContent = data.stats.failed_files;
        document.getElementById('stat-total').textContent = data.stats.total_files;
        // Push stats
        if (data.push_stats) {
            document.getElementById('stat-push-ok').textContent = data.push_stats.push_success;
            document.getElementById('stat-push-fail').textContent = data.push_stats.push_failed;
        }
        // Services — 3 states: active, failed, inactive — grouped
        const container = document.getElementById('service-list');
        const protocolSvcs = data.services.filter(s => s.group === 'protocol');
        const videoSvcs = data.services.filter(s => s.group === 'video');
        const monitoringSvcs = data.services.filter(s => s.group === 'monitoring');

        function renderSvcGroup(title, items) {
            let html = `<div class="service-group-header">${title}</div>`;
            html += items.map(svc => {
                let dotClass, badgeClass, statusText;
                if (svc.state === 'active') {
                    dotClass = 'dot-active';
                    badgeClass = 'badge-active';
                    statusText = t('status_running');
                } else if (svc.state === 'failed') {
                    dotClass = 'dot-error';
                    badgeClass = 'badge-error';
                    statusText = svc.error ? `Error: ${svc.error}` : t('status_error');
                } else {
                    dotClass = 'dot-inactive';
                    badgeClass = 'badge-inactive';
                    statusText = t('status_stopped');
                }
                const titleAttr = svc.error ? ` title="${svc.error}"` : '';
                return `
                <div class="service-item">
                    <div class="service-info">
                        <span class="service-dot ${dotClass}"></span>
                        <span class="service-name">${svc.name}</span>
                    </div>
                    <span class="service-status-badge ${badgeClass}"${titleAttr}>
                        ${statusText}
                    </span>
                </div>`;
            }).join('');
            return html;
        }

        let svcHtml = renderSvcGroup(t('group_protocol'), protocolSvcs);
        if (videoSvcs.length) svcHtml += renderSvcGroup(t('group_video'), videoSvcs);
        if (monitoringSvcs.length) svcHtml += renderSvcGroup(t('group_monitoring'), monitoringSvcs);
        container.innerHTML = svcHtml;
    } catch (err) {
        showToast(err.message, 'error');
    }
}

// ============================================================================
// Logs Page
// ============================================================================

let currentPage = 1;
let searchTimeout = null;

function debounceSearch() {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => loadLogs(), 400);
}

async function loadFileTypes() {
    try {
        const types = await API.get('/api/logs/file-types');
        const select = document.getElementById('filter-file-type');
        // Keep first option (All)
        while (select.options.length > 1) select.remove(1);
        types.forEach(ext => {
            const opt = document.createElement('option');
            opt.value = ext;
            opt.textContent = ext;
            select.appendChild(opt);
        });
    } catch { /* ignore */ }
}

async function loadLogs(page) {
    if (page !== undefined) currentPage = page;
    else currentPage = 1;

    const params = new URLSearchParams();
    params.set('page', currentPage);
    params.set('per_page', 20);

    const status = document.getElementById('filter-status').value;
    if (status) params.set('status', status);

    const dateFrom = document.getElementById('filter-date-from').value;
    if (dateFrom) params.set('date_from', dateFrom);

    const dateTo = document.getElementById('filter-date-to').value;
    if (dateTo) params.set('date_to', dateTo);

    const fileType = document.getElementById('filter-file-type').value;
    if (fileType) params.set('file_type', fileType);

    const search = document.getElementById('filter-search').value;
    if (search) params.set('search', search);

    try {
        const data = await API.get(`/api/logs?${params}`);
        renderLogs(data);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function renderLogs(data) {
    document.getElementById('logs-total').textContent = data.total;
    const tbody = document.getElementById('logs-body');

    if (!data.logs.length) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--text-muted)">${t('no_logs')}</td></tr>`;
        document.getElementById('pagination').innerHTML = '';
        return;
    }

    tbody.innerHTML = data.logs.map((log, i) => {
        const ext = getFileExtension(log.filename);
        const statusClass = log.status === 'SUCCESS' ? 'badge-active' : 'badge-inactive';
        const statusText = log.status === 'SUCCESS' ? t('status_success') : t('status_failed');
        const fileBasename = log.filename.split('/').pop();
        const num = (data.page - 1) * data.per_page + i + 1;
        return `
            <tr>
                <td>${num}</td>
                <td>${formatTime(log.timestamp)}</td>
                <td title="${log.filename}">${fileBasename}</td>
                <td>${formatSize(log.filesize)}</td>
                <td><span class="file-type-badge">${ext || '—'}</span></td>
                <td><span class="service-status-badge ${statusClass}">${statusText}</span></td>
            </tr>
        `;
    }).join('');

    renderPagination(data.page, data.total_pages);
}

function renderPagination(current, total) {
    const container = document.getElementById('pagination');
    if (total <= 1) { container.innerHTML = ''; return; }

    let html = '';
    html += `<button class="btn btn-ghost btn-sm" ${current <= 1 ? 'disabled' : ''} onclick="loadLogs(${current - 1})">‹</button>`;

    const range = 2;
    for (let i = 1; i <= total; i++) {
        if (i === 1 || i === total || (i >= current - range && i <= current + range)) {
            html += `<button class="btn btn-sm ${i === current ? 'btn-primary' : 'btn-ghost'}" onclick="loadLogs(${i})">${i}</button>`;
        } else if (i === current - range - 1 || i === current + range + 1) {
            html += `<span class="pagination-dots">…</span>`;
        }
    }

    html += `<button class="btn btn-ghost btn-sm" ${current >= total ? 'disabled' : ''} onclick="loadLogs(${current + 1})">›</button>`;
    container.innerHTML = html;
}

function clearFilters() {
    document.getElementById('filter-status').value = '';
    document.getElementById('filter-date-from').value = '';
    document.getElementById('filter-date-to').value = '';
    document.getElementById('filter-file-type').value = '';
    document.getElementById('filter-search').value = '';
    loadLogs();
}

// ============================================================================
// Utilities
// ============================================================================

function getFileExtension(filename) {
    if (!filename || !filename.includes('.')) return '';
    return '.' + filename.split('.').pop().toLowerCase();
}

function formatSize(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    let size = bytes;
    while (size >= 1024 && i < units.length - 1) { size /= 1024; i++; }
    return size.toFixed(i > 0 ? 1 : 0) + ' ' + units[i];
}

function formatTime(ts) {
    if (!ts) return '—';
    const d = new Date(ts + 'Z');
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ============================================================================
// Push Logs Page
// ============================================================================

let pushCurrentPage = 1;
let pushSearchTimeout = null;

function debouncePushSearch() {
    clearTimeout(pushSearchTimeout);
    pushSearchTimeout = setTimeout(() => loadPushLogs(), 400);
}

async function loadPushLogs(page) {
    if (page !== undefined) pushCurrentPage = page;
    else pushCurrentPage = 1;

    const params = new URLSearchParams();
    params.set('page', pushCurrentPage);
    params.set('per_page', 20);

    const status = document.getElementById('push-filter-status').value;
    if (status) params.set('status', status);
    const dateFrom = document.getElementById('push-filter-date-from').value;
    if (dateFrom) params.set('date_from', dateFrom);
    const dateTo = document.getElementById('push-filter-date-to').value;
    if (dateTo) params.set('date_to', dateTo);
    const search = document.getElementById('push-filter-search').value;
    if (search) params.set('search', search);

    try {
        const data = await API.get(`/api/push-logs?${params}`);
        renderPushLogs(data);
    } catch (err) {
        showToast(err.message, 'error');
    }
}

function renderPushLogs(data) {
    document.getElementById('push-logs-total').textContent = data.total;
    const tbody = document.getElementById('push-logs-body');

    if (!data.logs.length) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--text-muted)">${t('no_logs')}</td></tr>`;
        document.getElementById('push-pagination').innerHTML = '';
        return;
    }

    tbody.innerHTML = data.logs.map((log, i) => {
        const statusClass = log.status === 'SUCCESS' ? 'badge-active' : 'badge-error';
        const statusText = log.status === 'SUCCESS' ? t('status_success') : t('status_failed');
        const fileBasename = log.filename.split('/').pop();
        const num = (data.page - 1) * data.per_page + i + 1;
        const errorCell = log.error_msg
            ? `<span class="error-text" title="${log.error_msg}">${log.error_msg.substring(0, 40)}${log.error_msg.length > 40 ? '...' : ''}</span>`
            : '—';
        const retryBtn = log.status === 'FAILED'
            ? `<button class="btn btn-outline btn-sm" style="font-size:11px" onclick="retryPushFile(${log.id}, this)">🔄 ${t('btn_retry') || 'Thử lại'}</button>`
            : (log.status === 'RETRY' ? `<span style="color:var(--accent-cyan);font-size:11px">✅ ${t('status_retry') || 'Đã Retry'}</span>` : '');
        return `
            <tr>
                <td>${num}</td>
                <td>${formatTime(log.timestamp)}</td>
                <td title="${log.filename}">${fileBasename}</td>
                <td>${formatSize(log.filesize)}</td>
                <td><span class="service-status-badge ${statusClass}">${statusText}</span></td>
                <td>${errorCell}</td>
                <td>${retryBtn}</td>
            </tr>
        `;
    }).join('');

    // Pagination
    const pg = document.getElementById('push-pagination');
    if (data.total_pages <= 1) { pg.innerHTML = ''; return; }
    let html = `<button class="btn btn-ghost btn-sm" ${data.page <= 1 ? 'disabled' : ''} onclick="loadPushLogs(${data.page - 1})">\u2039</button>`;
    for (let i = 1; i <= data.total_pages; i++) {
        if (i === 1 || i === data.total_pages || (i >= data.page - 2 && i <= data.page + 2)) {
            html += `<button class="btn btn-sm ${i === data.page ? 'btn-primary' : 'btn-ghost'}" onclick="loadPushLogs(${i})">${i}</button>`;
        } else if (i === data.page - 3 || i === data.page + 3) {
            html += `<span class="pagination-dots">…</span>`;
        }
    }
    html += `<button class="btn btn-ghost btn-sm" ${data.page >= data.total_pages ? 'disabled' : ''} onclick="loadPushLogs(${data.page + 1})">\u203a</button>`;
    pg.innerHTML = html;
}

function clearPushFilters() {
    document.getElementById('push-filter-status').value = '';
    document.getElementById('push-filter-date-from').value = '';
    document.getElementById('push-filter-date-to').value = '';
    document.getElementById('push-filter-search').value = '';
    loadPushLogs();
}

async function retryPushFile(logId, btn) {
    if (btn) { btn.disabled = true; btn.textContent = '⏳...'; }
    try {
        await API.post('/api/push-logs/retry', { id: logId });
        showToast(t('retry_success') || 'File đã được đưa vào hàng chờ đẩy lại');
        loadPushLogs();
    } catch (err) {
        showToast(err.message || 'Lỗi khi thử lại', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '🔄 ' + (t('btn_retry') || 'Thử lại'); }
    }
}

// ============================================================================
// Init
// ============================================================================

document.addEventListener('DOMContentLoaded', () => {
    applyTranslations();

    // Sync lang select with saved preference
    const savedLang = localStorage.getItem('lang') || 'vi';
    const selects = document.querySelectorAll('.lang-select');
    selects.forEach(s => s.value = savedLang);

    // Sidebar nav click (TX-style)
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', () => {
            showPage(item.dataset.page);
        });
    });

    checkAuth();

    // Auto refresh device data every 15s
    setInterval(() => {
        if (document.getElementById('page-device')?.classList.contains('active')) {
            loadDeviceData();
        }
    }, 15000);
});

// ============================================================================
// Video Streaming Logs
// ============================================================================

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
