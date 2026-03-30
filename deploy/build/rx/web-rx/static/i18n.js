// ============================================================================
// BMC iNET-11A – RX Monitor i18n
// ============================================================================

const TRANSLATIONS = {
    vi: {
        // Login
        login_title: 'BMC iNET-11A',
        login_subtitle: 'Giám sát thiết bị nhận dữ liệu',
        login_username: 'Tên đăng nhập',
        login_password: 'Mật khẩu',
        login_btn: 'Đăng nhập',
        logout: 'Đăng xuất',

        // Change password
        change_pw_title: 'Đổi mật khẩu',
        change_pw_required: 'Bạn cần đổi mật khẩu mặc định trước khi tiếp tục.',
        current_password: 'Mật khẩu hiện tại',
        new_password: 'Mật khẩu mới',
        confirm_password: 'Xác nhận mật khẩu',
        change_pw_btn: 'Đổi mật khẩu',
        pw_mismatch: 'Mật khẩu xác nhận không khớp',
        pw_changed: 'Đổi mật khẩu thành công',

        // Sidebar
        nav_device: 'Thiết bị',
        nav_logs: 'Nhật ký nhận file',
        brand_sub: 'Giám sát thiết bị nhận dữ liệu',
        change_password: 'Đổi mật khẩu',

        // Device page
        page_device: 'Giám sát nhận dữ liệu',
        stat_today: 'File nhận hôm nay',
        stat_success: 'Thành công',
        stat_failed: 'Thất bại',
        stat_total: 'Tổng file',
        services_title: 'Trạng thái dịch vụ',
        status_running: 'Đang chạy',
        status_stopped: 'Đã dừng',
        status_error: 'Lỗi',

        // Logs page
        page_logs: 'Nhật ký nhận file',
        filter_title: 'Bộ lọc',
        filter_status: 'Trạng thái',
        filter_all: 'Tất cả',
        filter_success: 'Thành công',
        filter_failed: 'Thất bại',
        filter_date_from: 'Từ ngày',
        filter_date_to: 'Đến ngày',
        filter_file_type: 'Loại file',
        filter_search: 'Tìm kiếm',
        filter_clear: 'Xóa bộ lọc',
        logs_title: 'Danh sách file',
        col_time: 'Thời gian',
        col_filename: 'Tên file',
        col_size: 'Kích thước',
        col_type: 'Loại',
        col_status: 'Trạng thái',
        status_success: 'Thành công',
        status_failed: 'Thất bại',
        no_logs: 'Không có dữ liệu',

        // Push logs
        nav_push_logs: 'Nhật ký đẩy file',
        page_push_logs: 'Nhật ký đẩy file lên Server',
        btn_retry: 'Thử lại',
        confirm_retry: 'Bạn có chắc muốn thử đẩy lại file này?',
        retry_success: 'File đã được đưa vào hàng chờ đẩy lại',
        status_retry: 'Đã Retry',
        col_action: 'Hành động',
        push_logs_title: 'Danh sách file đẩy',
        stat_push_ok: 'Push thành công',
        stat_push_fail: 'Push thất bại',
        col_error: 'Lỗi',

        // Video
        group_protocol: '📡 Giao thức chuẩn',
        group_video: '🎥 Video',
        nav_video_logs: 'Video Logs',
        page_video_logs: 'Video Streaming Logs',
        video_journal_title: 'Journal Output',
        btn_refresh: '🔄 Làm mới',

        // Clear logs
        btn_clear_logs: '🗑️ Làm sạch dữ liệu',
        clear_logs_prompt: 'Nhập mật khẩu admin để xác nhận xóa dữ liệu:',
        clear_logs_success: 'Đã xóa dữ liệu thành công',
        clear_logs_error: 'Xóa dữ liệu thất bại',
        btn_cancel: 'Hủy',
        btn_confirm_delete: 'Xác nhận xóa',

        // Monitoring
        group_monitoring: '📊 Giám sát',
        svc_syslog_forwarder: 'SysLog',
        svc_snmptrap_forwarder: 'SNMP Traps',
        nav_syslog_logs: 'SysLog Logs',
        nav_snmptrap_logs: 'SNMP Logs',
        page_syslog_logs: 'SysLog Forwarder Logs',
        page_snmptrap_logs: 'SNMP Trap Forwarder Logs',
    },
    en: {
        // Login
        login_title: 'BMC iNET-11A',
        login_subtitle: 'Receiver Device Monitor',
        login_username: 'Username',
        login_password: 'Password',
        login_btn: 'Sign In',
        logout: 'Sign Out',

        // Change password
        change_pw_title: 'Change Password',
        change_pw_required: 'You must change the default password before continuing.',
        current_password: 'Current Password',
        new_password: 'New Password',
        confirm_password: 'Confirm Password',
        change_pw_btn: 'Change Password',
        pw_mismatch: 'Passwords do not match',
        pw_changed: 'Password changed successfully',

        // Sidebar
        nav_device: 'Device',
        nav_logs: 'Receive Logs',
        brand_sub: 'Receiver Device Monitor',
        change_password: 'Change Password',

        // Device page
        page_device: 'Monitor receiver device',
        stat_today: 'Files received today',
        stat_success: 'Success',
        stat_failed: 'Failed',
        stat_total: 'Total files',
        services_title: 'Service Status',
        status_running: 'Running',
        status_stopped: 'Stopped',
        status_error: 'Error',

        // Logs page
        page_logs: 'Received File Logs',
        filter_title: 'Filters',
        filter_status: 'Status',
        filter_all: 'All',
        filter_success: 'Success',
        filter_failed: 'Failed',
        filter_date_from: 'Date From',
        filter_date_to: 'Date To',
        filter_file_type: 'File Type',
        filter_search: 'Search',
        filter_clear: 'Clear Filters',
        logs_title: 'File List',
        col_time: 'Time',
        col_filename: 'Filename',
        col_size: 'Size',
        col_type: 'Type',
        col_status: 'Status',
        status_success: 'Success',
        status_failed: 'Failed',
        no_logs: 'No data available',

        // Push logs
        nav_push_logs: 'Push Logs',
        page_push_logs: 'File Push Logs to Server',
        btn_retry: 'Retry',
        confirm_retry: 'Are you sure you want to retry this file?',
        retry_success: 'File has been queued for retry',
        status_retry: 'Retried',
        col_action: 'Action',
        push_logs_title: 'Pushed Files',
        stat_push_ok: 'Push Success',
        stat_push_fail: 'Push Failed',
        col_error: 'Error',

        // Video
        group_protocol: '📡 Standard Protocols',
        group_video: '🎥 Video',
        nav_video_logs: 'Video Logs',
        page_video_logs: 'Video Streaming Logs',
        video_journal_title: 'Journal Output',
        btn_refresh: '🔄 Refresh',

        // Clear logs
        btn_clear_logs: '🗑️ Clear Data',
        clear_logs_prompt: 'Enter admin password to confirm data deletion:',
        clear_logs_success: 'Data cleared successfully',
        clear_logs_error: 'Failed to clear data',
        btn_cancel: 'Cancel',
        btn_confirm_delete: 'Confirm delete',

        // Monitoring
        group_monitoring: '📊 Monitoring',
        svc_syslog_forwarder: 'SysLog',
        svc_snmptrap_forwarder: 'SNMP Traps',
        nav_syslog_logs: 'SysLog Logs',
        nav_snmptrap_logs: 'SNMP Logs',
        page_syslog_logs: 'SysLog Forwarder Logs',
        page_snmptrap_logs: 'SNMP Trap Forwarder Logs',
    }
};

let currentLang = localStorage.getItem('lang') || 'vi';

function t(key) {
    return TRANSLATIONS[currentLang]?.[key] || TRANSLATIONS['vi']?.[key] || key;
}

function setLang(lang) {
    currentLang = lang;
    localStorage.setItem('lang', lang);
    applyTranslations();
}

function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        const text = t(key);
        if (el.tagName === 'INPUT' && el.type !== 'submit') {
            el.placeholder = text;
        } else {
            el.textContent = text;
        }
    });
}
