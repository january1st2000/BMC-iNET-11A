/* ============================================================================
   BMC iNET-11A – Internationalization (i18n)
   Supported: vi (Vietnamese - default), en (English)
   ============================================================================ */

const TRANSLATIONS = {
    vi: {
        // Browser title
        page_title: 'BMC iNET-11A – Quản lý thiết bị truyền dẫn một chiều',

        // Login
        login_title: 'BMC iNET-11A',
        login_subtitle: 'Quản lý thiết bị truyền dẫn một chiều',
        login_username: 'Tên đăng nhập',
        login_password: 'Mật khẩu',
        login_btn: 'Đăng nhập',

        // Topbar
        brand_sub: 'Quản lý thiết bị truyền dẫn một chiều',
        change_password: 'Đổi mật khẩu',
        logout: 'Đăng xuất',

        // Navigation
        nav_dashboard: 'Dashboard',
        nav_logs: 'Nhật ký',
        nav_config: 'Cấu hình',
        nav_device: 'Thiết bị',
        nav_services: 'Dịch vụ',
        nav_users: 'Tài khoản',
        nav_file_config: 'Truyền File',
        tx_header: 'TX \u2014 Đầu vào',
        rx_header: 'RX \u2014 Đầu ra',
        nav_users: 'Tài khoản',
        group_file: '📁 Truyền File',
        nav_file_config: 'Cấu hình Server',
        nav_file_logs: 'Nhật ký',
        group_tcp: '🔌 Giao thức TCP',
        nav_tcp_config: 'Cấu hình',
        nav_tcp_logs: 'Nhật ký',
        group_udp: '📡 Giao thức UDP',
        nav_udp_config: 'Cấu hình',
        nav_udp_logs: 'Nhật ký',
        group_video: '🎥 Video Streaming',
        nav_video_config: 'Cấu hình',
        nav_video_logs: 'Nhật ký',

        // Device Overview
        page_device: 'Tổng quan Thiết bị',
        stat_files_today: 'File truyền hôm nay',
        stat_bytes_today: 'Dung lượng hôm nay',
        stat_total_files: 'Tổng file đã truyền',
        service_status: 'Trạng thái Dịch vụ',
        loading: 'Đang tải...',
        transmitting: '● ĐANG TRUYỀN DỮ LIỆU',
        ready: '○ SẴN SÀNG',
        diode_label: 'DIODE DỮ LIỆU MỘT CHIỀU',
        input_label: 'ĐẦU VÀO',
        output_label: 'ĐẦU RA',
        tx_label: 'TX (Phía thấp)',
        rx_label: 'RX (Phía cao)',
        status_active: 'Đang chạy',
        status_inactive: 'Đã dừng',

        // Services
        page_services: 'Quản lý Dịch vụ',
        services_title: 'Trạng thái Dịch vụ',
        svc_file_transfer: 'Truyền File',
        svc_tcp_forwarder: 'Giao thức TCP',
        svc_udp_forwarder: 'Giao thức UDP',
        svc_video_streaming: 'Video Streaming',
        svc_syslog_forwarder: 'SysLog',
        svc_snmptrap_forwarder: 'SNMP Traps',
        group_protocol: '📡 Giao thức chuẩn',
        group_monitoring: '📊 Giám sát',
        group_syslog: '📊 SysLog',
        nav_syslog_config: 'Cấu hình',
        nav_syslog_logs: 'Nhật ký',
        group_snmptrap: '🔔 SNMP Traps',
        nav_snmptrap_config: 'Cấu hình',
        nav_snmptrap_logs: 'Nhật ký',
        label_enable: 'Bật',
        label_disable: 'Tắt',
        service_enabled: 'Dịch vụ đã được bật',
        service_disabled: 'Dịch vụ đã được tắt',
        btn_clear_logs: '🗑️ Làm sạch dữ liệu',
        clear_logs_prompt: 'Nhập mật khẩu admin để xác nhận xóa dữ liệu:',
        clear_logs_success: 'Đã xóa dữ liệu thành công',
        clear_logs_error: 'Xóa dữ liệu thất bại',
        btn_cancel: 'Hủy',
        btn_confirm_delete: 'Xác nhận xóa',

        // Page titles
        page_file_config: 'Cấu hình truyền file',
        page_file_logs: 'Nhật ký Truyền File',
        page_tcp_config: 'Cấu hình TCP Forwarder',
        page_tcp_logs: 'TCP Forwarder Logs',
        page_udp_config: 'Cấu hình UDP Forwarder',
        page_udp_logs: 'UDP Forwarder Logs',
        page_video_config: 'Cấu hình Video Streaming',
        page_video_logs: 'Video Streaming Logs',
        page_syslog_config: 'Cấu hình SysLog Forwarder',
        page_syslog_logs: 'SysLog Forwarder Logs',
        page_snmptrap_config: 'Cấu hình SNMP Trap Forwarder',
        page_snmptrap_logs: 'SNMP Trap Forwarder Logs',
        page_qos_config: 'QoS — Quản lý băng thông',
        qos_bandwidth_allocation: 'Phân chia băng thông',
        qos_enable: 'Bật QoS',
        qos_total: 'Tổng:',
        qos_total_error: 'Tổng phải bằng 100%',
        qos_enabled_msg: 'QoS đã bật',
        qos_disabled_msg: 'QoS đã tắt',

        // Users
        page_users: 'Quản lý Người dùng',
        add_user: '+ Thêm User',
        th_username: 'Tên đăng nhập',
        th_service_type: 'Loại dịch vụ',
        th_home_dir: 'Thư mục',
        th_created: 'Ngày tạo',
        th_actions: 'Thao tác',
        no_users: 'Chưa có người dùng nào',
        btn_delete: 'Xóa',
        user_created: 'Đã tạo người dùng "{name}" ({type})',
        user_deleted: 'Đã xóa người dùng "{name}"',

        // Add User Modal
        modal_add_user: 'Thêm Người dùng',
        label_username: 'Tên đăng nhập',
        label_password: 'Mật khẩu',
        service_type_label: 'Loại dịch vụ',
        data_dir_hint: 'Thư mục dữ liệu: <code>/home/bmc/data/&lt;dịch vụ&gt;/&lt;tên user&gt;</code>',
        btn_cancel: 'Hủy',
        btn_create_user: 'Tạo User',

        // Delete User Modal
        modal_delete_title: '⚠️ Xác nhận Xóa',
        delete_confirm_text: 'Bạn đang xóa người dùng',
        delete_irreversible: 'Thao tác này không thể hoàn tác.',
        delete_admin_pw: 'Nhập mật khẩu Admin để xác nhận',
        delete_admin_placeholder: 'Mật khẩu admin',
        btn_delete_user: '🗑️ Xóa User',
        enter_admin_pw: 'Vui lòng nhập mật khẩu admin',

        // Change Password Modal
        modal_change_pw: 'Đổi mật khẩu',
        modal_change_pw_forced: 'Đổi mật khẩu (bắt buộc)',
        current_password: 'Mật khẩu hiện tại',
        new_password: 'Mật khẩu mới',
        confirm_password: 'Xác nhận mật khẩu mới',
        btn_save: 'Lưu',
        pw_mismatch: 'Mật khẩu xác nhận không khớp',
        pw_changed: 'Đổi mật khẩu thành công',

        // Server Config
        page_config: 'Cấu hình Server Đích',
        config_ftp_title: 'Cấu hình kết nối Server đích',
        config_protocol: 'Giao thức',
        config_host: 'Host / IP',
        config_port: 'Cổng (Port)',
        config_username: 'Tên đăng nhập',
        config_password: 'Mật khẩu',
        config_remote_dir: 'Thư mục từ xa',
        config_auth_mode: 'Phương thức xác thực',
        auth_password: 'Mật khẩu',
        auth_key: 'SSH Key (Preshared)',
        config_ssh_key_path: 'Đường dẫn SSH Key (trên RX)',
        config_tcp_title: 'TCP Forwarder',
        config_udp_title: 'UDP Forwarder',
        config_listen_port: 'Port lắng nghe',
        config_target_ip: 'IP đích',
        config_target_port: 'Port đích',
        btn_save_config: '💾 Lưu cấu hình',
        config_saved: 'Cấu hình đã được lưu',

        // Transfer Logs
        page_logs: 'Nhật ký Truyền File',
        filter_all_status: 'Tất cả trạng thái',
        filter_all_types: 'Tất cả loại file',
        filter_success: 'Thành công',
        filter_read_error: 'Lỗi đọc',
        filter_delete_error: 'Lỗi xóa',
        btn_clear_filter: 'Xóa bộ lọc',
        th_time: 'Thời gian',
        th_filename: 'Tên file',
        th_filesize: 'Kích thước',
        th_duration: 'Thời lượng',
        th_status: 'Trạng thái',
        no_records: 'Không có bản ghi nào',
        log_status_success: 'Thành công',
        log_status_failed: 'Lỗi',

        // Video Streaming
        nav_video_config: 'Video Streaming',
        nav_video_logs: 'Video Logs',
        page_video_config: 'Video Streaming',
        page_video_logs: 'Video Streaming Logs',
        config_video_title: '🎥 Video Streaming',
        config_video_port1: 'Port lắng nghe luồng 1',
        config_video_port2: 'Port lắng nghe luồng 2',
        config_video_dest_ip: 'IP đích (Server nhận)',
        config_video_dest_port1: 'Port đích luồng 1',
        config_video_dest_port2: 'Port đích luồng 2',
        config_video_current: 'Cấu hình hiện tại',
        video_config_hint: 'Thay đổi cấu hình tại trang "Cấu hình Server"',
        video_journal_title: 'Journal Output',
        btn_refresh: '🔄 Làm mới',
    },

    en: {
        // Browser title
        page_title: 'BMC iNET-11A – Data Diode Management',

        // Login
        login_title: 'BMC iNET-11A',
        login_subtitle: 'Data Diode Management',
        login_username: 'Username',
        login_password: 'Password',
        login_btn: 'Login',

        // Topbar
        brand_sub: 'Data Diode Management',
        change_password: 'Change Password',
        logout: 'Logout',

        // Navigation
        nav_dashboard: 'Dashboard',
        nav_logs: 'Logs',
        nav_config: 'Configuration',
        nav_device: 'Device',
        nav_services: 'Services',
        nav_users: 'Accounts',
        nav_file_config: 'File Transfer',
        tx_header: 'TX \u2014 Input',
        rx_header: 'RX \u2014 Output',
        group_file: '📁 File Transfer',
        nav_file_config: 'Server Config',
        nav_file_logs: 'Logs',
        group_tcp: '🔌 TCP Protocol',
        nav_tcp_config: 'Config',
        nav_tcp_logs: 'Logs',
        group_udp: '📡 UDP Protocol',
        nav_udp_config: 'Config',
        nav_udp_logs: 'Logs',
        group_video: '🎥 Video Streaming',
        nav_video_config: 'Config',
        nav_video_logs: 'Logs',
        nav_logs: 'Transfer Logs',

        // Device Overview
        page_device: 'Device Overview',
        stat_files_today: 'Files Transferred Today',
        stat_bytes_today: 'Data Transferred Today',
        stat_total_files: 'Total Files Transferred',
        service_status: 'Service Status',
        loading: 'Loading...',
        transmitting: '● TRANSMITTING DATA',
        ready: '○ READY',
        diode_label: 'DATA DIODE — ONE WAY',
        input_label: 'INPUT',
        output_label: 'OUTPUT',
        tx_label: 'TX (Low-Side)',
        rx_label: 'RX (High-Side)',
        status_active: 'Active',
        status_inactive: 'Inactive',

        // Services
        page_services: 'Service Management',
        services_title: 'Service Status',
        svc_file_transfer: 'File Transfer',
        svc_tcp_forwarder: 'TCP Protocol',
        svc_udp_forwarder: 'UDP Protocol',
        svc_video_streaming: 'Video Streaming',
        svc_syslog_forwarder: 'SysLog',
        svc_snmptrap_forwarder: 'SNMP Traps',
        group_protocol: '📡 Standard Protocols',
        group_monitoring: '📊 Monitoring',
        group_syslog: '📊 SysLog',
        nav_syslog_config: 'Config',
        nav_syslog_logs: 'Logs',
        group_snmptrap: '🔔 SNMP Traps',
        nav_snmptrap_config: 'Config',
        nav_snmptrap_logs: 'Logs',
        label_enable: 'Enable',
        label_disable: 'Disable',
        service_enabled: 'Service enabled',
        service_disabled: 'Service disabled',
        btn_clear_logs: '🗑️ Clear Data',
        clear_logs_prompt: 'Enter admin password to confirm data deletion:',
        clear_logs_success: 'Data cleared successfully',
        clear_logs_error: 'Failed to clear data',
        btn_cancel: 'Cancel',
        btn_confirm_delete: 'Confirm delete',

        // Page titles
        page_file_config: 'File Transfer Config',
        page_file_logs: 'File Transfer Logs',
        page_tcp_config: 'TCP Forwarder Config',
        page_tcp_logs: 'TCP Forwarder Logs',
        page_udp_config: 'UDP Forwarder Config',
        page_udp_logs: 'UDP Forwarder Logs',
        page_video_config: 'Video Streaming Config',
        page_video_logs: 'Video Streaming Logs',
        page_syslog_config: 'SysLog Forwarder Config',
        page_syslog_logs: 'SysLog Forwarder Logs',
        page_snmptrap_config: 'SNMP Trap Forwarder Config',
        page_snmptrap_logs: 'SNMP Trap Forwarder Logs',
        page_qos_config: 'QoS — Bandwidth Management',
        qos_bandwidth_allocation: 'Bandwidth Allocation',
        qos_enable: 'Enable QoS',
        qos_total: 'Total:',
        qos_total_error: 'Total must be 100%',
        qos_enabled_msg: 'QoS enabled',
        qos_disabled_msg: 'QoS disabled',

        // Users
        page_users: 'User Management',
        add_user: '+ Add User',
        th_username: 'Username',
        th_service_type: 'Service Type',
        th_home_dir: 'Home Directory',
        th_created: 'Created',
        th_actions: 'Actions',
        no_users: 'No users yet',
        btn_delete: 'Delete',
        user_created: 'User "{name}" created ({type})',
        user_deleted: 'User "{name}" has been deleted',

        // Add User Modal
        modal_add_user: 'Add User',
        label_username: 'Username',
        label_password: 'Password',
        service_type_label: 'Service Type',
        data_dir_hint: 'Data directory: <code>/home/bmc/data/&lt;service&gt;/&lt;username&gt;</code>',
        btn_cancel: 'Cancel',
        btn_create_user: 'Create User',

        // Delete User Modal
        modal_delete_title: '⚠️ Confirm Deletion',
        delete_confirm_text: 'You are deleting user',
        delete_irreversible: 'This action cannot be undone.',
        delete_admin_pw: 'Enter Admin password to confirm',
        delete_admin_placeholder: 'Admin password',
        btn_delete_user: '🗑️ Delete User',
        enter_admin_pw: 'Please enter admin password',

        // Change Password Modal
        modal_change_pw: 'Change Password',
        modal_change_pw_forced: 'Change Password (required)',
        current_password: 'Current Password',
        new_password: 'New Password',
        confirm_password: 'Confirm New Password',
        btn_save: 'Save',
        pw_mismatch: 'Passwords do not match',
        pw_changed: 'Password changed successfully',

        // Server Config
        page_config: 'Server Configuration',
        config_ftp_title: 'Server Target Configuration',
        config_protocol: 'Protocol',
        config_host: 'Host / IP',
        config_port: 'Port',
        config_username: 'Username',
        config_password: 'Password',
        config_remote_dir: 'Remote Directory',
        config_auth_mode: 'Authentication Method',
        auth_password: 'Password',
        auth_key: 'SSH Key (Preshared)',
        config_ssh_key_path: 'SSH Key Path (on RX)',
        config_tcp_title: 'TCP Forwarder',
        config_udp_title: 'UDP Forwarder',
        config_listen_port: 'Listen Port',
        config_target_ip: 'Target IP',
        config_target_port: 'Target Port',
        btn_save_config: '💾 Save Configuration',
        config_saved: 'Configuration saved',

        // Transfer Logs
        page_logs: 'Transfer Logs',
        filter_all_status: 'All statuses',
        filter_all_types: 'All file types',
        filter_success: 'Success',
        filter_read_error: 'Read Error',
        filter_delete_error: 'Delete Error',
        btn_clear_filter: 'Clear Filters',
        th_time: 'Time',
        th_filename: 'Filename',
        th_filesize: 'Size',
        th_duration: 'Duration',
        th_status: 'Status',
        no_records: 'No records found',
        log_status_success: 'Success',
        log_status_failed: 'Failed',

        // Video Streaming
        nav_video_config: 'Video Streaming',
        nav_video_logs: 'Video Logs',
        page_video_config: 'Video Streaming',
        page_video_logs: 'Video Streaming Logs',
        config_video_title: '🎥 Video Streaming',
        config_video_port1: 'Listen Port Stream 1',
        config_video_port2: 'Listen Port Stream 2',
        config_video_dest_ip: 'Destination IP (Server)',
        config_video_dest_port1: 'Dest Port Stream 1',
        config_video_dest_port2: 'Dest Port Stream 2',
        config_video_current: 'Current Configuration',
        video_config_hint: 'Change config on the "Server Config" page',
        video_journal_title: 'Journal Output',
        btn_refresh: '🔄 Refresh',
    }
};

// Service name i18n mapping
const SVC_NAME_KEYS = {
    'file_transfer': 'svc_file_transfer',
    'tcp_forwarder': 'svc_tcp_forwarder',
    'udp_forwarder': 'svc_udp_forwarder',
    'video_streaming': 'svc_video_streaming',
    'syslog_forwarder': 'svc_syslog_forwarder',
    'snmptrap_forwarder': 'svc_snmptrap_forwarder',
};

// Current language
let currentLang = localStorage.getItem('bmc_lang') || 'vi';

/**
 * Get translated string by key.
 * Supports {name} placeholders: t('user_created', {name: 'foo', type: 'FTP'})
 */
function t(key, params = {}) {
    let str = TRANSLATIONS[currentLang]?.[key] || TRANSLATIONS['vi'][key] || key;
    for (const [k, v] of Object.entries(params)) {
        str = str.replace(`{${k}}`, v);
    }
    return str;
}

/**
 * Switch language and update all UI elements.
 * Also re-renders dynamic content on current page.
 */
function setLanguage(lang) {
    currentLang = lang;
    localStorage.setItem('bmc_lang', lang);
    applyTranslations();

    // Update browser title
    document.title = t('page_title');

    // Re-render current page to update JS-generated content
    switch (currentPage) {
        case 'device': loadDeviceStatus(); break;
        case 'services': loadServices(); break;
        case 'users': loadUsers(); break;
        case 'logs': loadLogs(logsPage); break;
    }
}

/**
 * Apply translations to all elements with data-i18n attribute.
 */
function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        const translated = t(key);
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
            if (el.hasAttribute('placeholder')) {
                el.placeholder = translated;
            }
        } else if (el.tagName === 'OPTION') {
            el.textContent = translated;
        } else {
            el.innerHTML = translated;
        }
    });

    // Sync all language selectors
    document.querySelectorAll('.lang-select').forEach(sel => sel.value = currentLang);

    // Update HTML lang attribute
    document.documentElement.lang = currentLang === 'vi' ? 'vi' : 'en';
}
