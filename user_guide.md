# HƯỚNG DẪN SỬ DỤNG HỆ THỐNG QUẢN TRỊ BMC iNET-11A

## Thiết bị truyền dẫn dữ liệu một chiều (Data Diode)

---

## 1. Giới thiệu tổng quan

**BMC iNET-11A** là thiết bị truyền dẫn dữ liệu một chiều (Data Diode) đảm bảo an toàn thông tin cho việc truyền dữ liệu giữa các mạng. Dữ liệu chỉ đi **một chiều** từ TX (Đầu vào) sang RX (Đầu ra), không cho phép chiều ngược lại.

### Mô hình kết nối tổng quan

![Mô hình kết nối tổng quan BMC iNET-11A](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/diagram_overview_v2_1774521632734.png)

> [!NOTE]
> Địa chỉ IP của TX và RX được cấp **động** bởi hệ thống mạng. Quản trị viên cần xác định địa chỉ IP thực tế của thiết bị trong mạng.

### Đăng nhập hệ thống

Truy cập giao diện quản trị thông qua trình duyệt web:
- **TX (Đầu vào):** `http://<TX_IP>:5000`
- **RX (Đầu ra):** `http://<RX_IP>:5000`

**Thông tin đăng nhập mặc định:**
- Tên đăng nhập: `admin`
- Mật khẩu: `admin`

> [!IMPORTANT]
> Sau khi đăng nhập lần đầu, hệ thống sẽ yêu cầu đổi mật khẩu. Hãy đặt mật khẩu mới có độ bảo mật cao.

![Giao diện đăng nhập BMC iNET-11A](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_login_png_1774520548995.png)

---

## 2. Tổng quan Thiết bị (Dashboard)

Sau khi đăng nhập, trang **Tổng quan Thiết bị** hiển thị các thông tin chính:

- **Sơ đồ kết nối:** Mô hình trực quan hiển thị đường truyền dữ liệu từ Đầu vào (TX) → Data Diode → Đầu ra (RX), kèm trạng thái hoạt động.
- **Thống kê truyền file:**
  - Số file truyền hôm nay
  - Dung lượng truyền hôm nay
  - Tổng file đã truyền
- **Trạng thái Dịch vụ:** Danh sách tất cả các dịch vụ và trạng thái hoạt động (Đang chạy / Đã dừng / Lỗi).

![Trang Tổng quan Thiết bị](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_dashboard_png_1774520595175.png)

---

## 3. Quản lý Dịch vụ

Trang **Quản lý Dịch vụ** cho phép **Bật/Tắt** từng dịch vụ riêng biệt. Các dịch vụ được chia thành 3 nhóm:

### 3.1 Giao thức chuẩn
| Dịch vụ | Mô tả |
|---------|-------|
| **Truyền File** | Truyền file tự động qua FTP/SFTP |
| **Giao thức TCP** | Chuyển tiếp kết nối TCP từ TX sang RX |
| **Giao thức UDP** | Chuyển tiếp gói tin UDP từ TX sang RX |

### 3.2 Video Streaming
| Dịch vụ | Mô tả |
|---------|-------|
| **Video Streaming** | Truyền luồng video (Bodycam) qua UDP |

### 3.3 Giám sát
| Dịch vụ | Mô tả |
|---------|-------|
| **SysLog** | Chuyển tiếp nhật ký hệ thống (Syslog) sang RX |
| **SNMP Traps** | Chuyển tiếp cảnh báo SNMP sang RX |

### Thao tác Bật/Tắt dịch vụ

1. Vào trang **Dịch vụ** từ sidebar bên trái
2. Nhấn nút **Bật/Tắt** tương ứng với dịch vụ cần thay đổi
3. Khi **Bật** dịch vụ trên TX, dịch vụ tương ứng bên RX cũng sẽ được **tự động bật**
4. Khi **Tắt** dịch vụ trên TX, dịch vụ tương ứng bên RX cũng sẽ được **tự động tắt**

> [!NOTE]
> Việc đồng bộ trạng thái Bật/Tắt từ TX sang RX diễn ra **tự động** trong khoảng 10 giây. Dịch vụ **Config Receive** bên RX luôn hoạt động và không bị ảnh hưởng.

![Trang Quản lý Dịch vụ](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_services_png_1774520613407.png)

---

## 4. Truyền File

### Mô hình kết nối

![Mô hình truyền file qua Data Diode](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/diagram_file_transfer_1774521329333.png)

### 4.1 Cấu hình Server truyền file

Trang **Cấu hình Server** cho phép thiết lập thông số cho dịch vụ truyền file:

| Thông số | Mô tả | Giá trị mặc định |
|----------|-------|-------------------|
| Giao thức | FTP hoặc SFTP | FTP |
| FTP Port | Cổng FTP | 21 |
| SFTP Port | Cổng SFTP | 22 |
| Thư mục gốc | Thư mục lưu file trên TX | /home/bmc/ftp_root |
| Server đích (RX) | IP server nhận file | IP thiết bị RX |
| Thư mục đích | Thư mục đẩy file trên server đích | /data/incoming |

**Thao tác:**
1. Điền các thông tin cấu hình phù hợp
2. Nhấn nút **💾 Lưu cấu hình** để áp dụng

![Cấu hình Server truyền file](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_file_config_png_1774520623945.png)

### 4.2 Quản lý Tài khoản

Trang **Tài khoản** cho phép quản lý người dùng được phép upload file lên thiết bị TX thông qua FTP/SFTP.

**Thao tác:**
1. Nhấn nút **+ Thêm User** để tạo tài khoản mới
2. Nhập **tên đăng nhập** và **mật khẩu** cho user
3. Chọn **loại dịch vụ** (FTP hoặc SFTP)
4. Hệ thống sẽ tự động tạo thư mục home cho user

**Quản lý user hiện có:**
- Nhấn nút **Xóa** để xóa tài khoản
- Mỗi user có thư mục riêng để upload file

![Quản lý Tài khoản](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_users_png_1774520634248.png)

### 4.3 Nhật ký Truyền File

Trang **Nhật ký** hiển thị lịch sử các file đã truyền qua Data Diode, bao gồm:

| Cột | Mô tả |
|-----|-------|
| Thời gian | Thời điểm truyền file |
| Tên file | Tên file đã truyền |
| Kích thước | Dung lượng file |
| Trạng thái | Thành công / Thất bại |
| Thời gian truyền | Thời gian hoàn tất (giây) |

**Bộ lọc:** Có thể lọc theo trạng thái (Tất cả / Thành công / Thất bại) và tìm kiếm theo tên file.

**Làm sạch dữ liệu:** Nhấn nút **🗑️ Làm sạch dữ liệu** → nhập mật khẩu admin → xác nhận xóa để xóa toàn bộ nhật ký.

![Nhật ký Truyền File](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_file_logs_png_1774520646420.png)

---

## 5. Giao thức TCP

### Mô hình kết nối

![Mô hình chuyển tiếp TCP](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/diagram_tcp_1774521341889.png)

### Cấu hình TCP Forwarder

Thiết lập thông số chuyển tiếp kết nối TCP:

| Thông số | Mô tả |
|----------|-------|
| Port lắng nghe (TX) | Cổng TX nhận kết nối TCP từ client |
| IP đích (RX) | Địa chỉ IP server đích bên RX |
| Port đích (RX) | Cổng đích trên server RX |

![Cấu hình TCP Forwarder](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_tcp_config_png_1774520663838.png)

---

## 6. Giao thức UDP

### Mô hình kết nối

![Mô hình chuyển tiếp UDP](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/diagram_udp_1774521358016.png)

### Cấu hình UDP Forwarder

| Thông số | Mô tả |
|----------|-------|
| Port lắng nghe (TX) | Cổng TX nhận gói tin UDP |
| IP đích (RX) | Địa chỉ IP server nhận UDP bên RX |
| Port đích (RX) | Cổng đích trên server RX |

![Cấu hình UDP Forwarder](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_udp_config_png_1774520672925.png)

---

## 7. Video Streaming

### Mô hình kết nối

![Mô hình Video Streaming qua Data Diode](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/diagram_video_1774521376143.png)

### Cấu hình Video Streaming

Hỗ trợ **2 luồng video** (Bodycam) đồng thời:

| Thông số | Mô tả |
|----------|-------|
| Port lắng nghe 1 | Cổng nhận luồng video 1 trên TX |
| Port lắng nghe 2 | Cổng nhận luồng video 2 trên TX |
| IP đích (RX) | Địa chỉ IP máy hiển thị bên RX |
| Port đích 1 | Cổng phát luồng video 1 trên RX |
| Port đích 2 | Cổng phát luồng video 2 trên RX |

![Cấu hình Video Streaming](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_video_config_png_1774520685383.png)

---

## 8. SysLog Forwarder

### Mô hình kết nối

![Mô hình chuyển tiếp SysLog](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/diagram_syslog_1774521392955.png)

### Cấu hình SysLog

| Thông số | Mô tả | Mặc định |
|----------|-------|----------|
| Port lắng nghe (TX) | Cổng nhận syslog trên TX | 514 |
| IP Syslog Server (RX) | Địa chỉ IP Syslog server bên RX | — |
| Port đích (RX) | Cổng Syslog server bên RX | 514 |

![Cấu hình SysLog](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_syslog_config_png_1774520699961.png)

---

## 9. SNMP Traps

### Mô hình kết nối

![Mô hình chuyển tiếp SNMP Traps](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/diagram_syslog_1774521392955.png)

### Cấu hình SNMP Traps

| Thông số | Mô tả | Mặc định |
|----------|-------|----------|
| Port lắng nghe (TX) | Cổng nhận SNMP trap trên TX | 162 |
| IP SNMP Manager (RX) | Địa chỉ IP SNMP manager bên RX | — |
| Port đích (RX) | Cổng SNMP manager bên RX | 162 |

![Cấu hình SNMP Traps](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_snmptrap_config_png_1774520710454.png)

---

## 10. Giám sát phía RX (Receiver Monitor)

Giao diện RX là trang **giám sát** cho phép theo dõi trạng thái nhận dữ liệu phía đầu ra.

### 10.1 Truy cập RX

Truy cập: `http://<RX_IP>:5000` và đăng nhập với tài khoản admin.

### 10.2 Trang Tổng quan RX

Hiển thị:
- **Sơ đồ kết nối** tương tự TX
- **Trạng thái dịch vụ** bên RX (nhận file, đẩy file, TCP/UDP, video, syslog, snmp)
- Trạng thái các dịch vụ được **đồng bộ tự động** từ TX

![Trang Tổng quan RX](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_rx_dashboard_png_1774520744214.png)

### 10.3 Nhật ký nhận file

Hiển thị danh sách các file đã nhận thành công từ TX, bao gồm:
- Thời gian nhận
- Tên file
- Kích thước
- Trạng thái

Hỗ trợ bộ lọc, tìm kiếm và **Làm sạch dữ liệu** tương tự TX.

![Nhật ký nhận file RX](C:/Users/Admin/.gemini/antigravity/brain/8a86d9f1-c6d4-43bc-81d4-f3160a09ed1d/guide_rx_receive_logs_png_1774520755611.png)

### 10.4 Nhật ký đẩy file

Hiển thị lịch sử các file đã được đẩy lên server đích từ RX, kèm trạng thái thành công/thất bại.

---

## 11. Các thao tác chung

### 11.1 Đổi mật khẩu

1. Nhấn nút **Đổi mật khẩu** ở góc trên bên phải
2. Nhập mật khẩu hiện tại
3. Nhập mật khẩu mới (2 lần)
4. Nhấn **Xác nhận**

### 11.2 Chuyển đổi ngôn ngữ

Hệ thống hỗ trợ 2 ngôn ngữ:
- **🇻🇳 Tiếng Việt**
- **🇬🇧 English**

Nhấn menu ngôn ngữ ở góc trên bên phải để chuyển đổi.

### 11.3 Đăng xuất

Nhấn nút **Đăng xuất** ở góc trên bên phải để thoát phiên làm việc.

---

## 12. Lưu ý quan trọng

> [!IMPORTANT]
> - Khi **Bật/Tắt** bất kỳ dịch vụ nào trên TX, trạng thái sẽ **tự động đồng bộ** sang RX trong khoảng 10 giây.
> - Sau khi **khởi động lại** thiết bị, tất cả dịch vụ đã được bật sẽ **tự động khởi động**.
> - Dịch vụ đã tắt sẽ **giữ trạng thái tắt** sau khi khởi động lại.

> [!WARNING]
> - Không tắt dịch vụ **Config Receive** trên RX — dịch vụ này cần thiết để đồng bộ cấu hình từ TX.
> - Xóa nhật ký truyền file là thao tác **không thể hoàn tác** — hệ thống yêu cầu xác nhận mật khẩu admin trước khi xóa.

---

*Tài liệu này được tạo cho phiên bản BMC iNET-11A — Hệ thống quản trị thiết bị truyền dẫn dữ liệu một chiều.*
