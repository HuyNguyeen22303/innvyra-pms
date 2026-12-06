# Innvyra PMS

Hệ thống quản lý khách sạn đa cơ sở (**Multi-hotel Property Management System**) và cổng quản trị Platform (**SaaS Administration**), gồm REST API tại [`backend/`](backend/README.md) và giao diện web tại [`frontend/`](frontend/README.md).

## Mục lục

- [Phân hệ và tính năng chính](#phân-hệ-và-tính-năng-chính)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Khởi chạy nhanh](#khởi-chạy-nhanh)
- [Kiểm thử và đóng gói](#kiểm-thử-và-đóng-gói)
- [Tài liệu chi tiết](#tài-liệu-chi-tiết)

---

## Phân hệ và tính năng chính

- **Đa khách sạn & Quản trị Platform (`/platform/login`)**: tiếp nhận và quản lý các cơ sở khách sạn, cấu hình gói thuê bao, hạn mức phòng và nhân sự, tạm ngưng/kích hoạt lại cơ sở với phiên đăng nhập Platform độc lập.
- **Xác thực, phân quyền & nhân sự (`/login`)**: hỗ trợ 6 vai trò (`ADMIN`, `MANAGER`, `RECEPTIONIST`, `ACCOUNTANT`, `HOUSEKEEPING`, `TECHNICIAN`), xác thực JWT kết hợp refresh token cookie, bảo vệ CSRF (`X-CSRF-Protection`), quản lý tài khoản nhân viên và bắt buộc đổi mật khẩu lần đầu.
- **Hạng phòng, phòng vật lý & hồ sơ khách**: quản lý hạng phòng/giá cơ sở, trạng thái phòng vật lý, sơ đồ phòng và hồ sơ khách hàng (hỗ trợ mã hóa/hash giấy tờ tùy thân khi cấu hình khóa).
- **Đặt phòng & Lưu trú**: tra phòng trống theo đêm, tạo đơn đặt phòng kèm cọc nguyên tử (`Idempotency-Key`), sửa đơn `CONFIRMED` trước khi nhận phòng (soft-void giữ liên kết folio, giữ snapshot giá đêm trùng, tự hủy yêu cầu QR đang chờ), hủy / `NO_SHOW` (kiểm tra ngày đến theo múi giờ khách sạn), check-in (hỗ trợ nhận phòng một phần), chuyển phòng cùng hạng, gia hạn lưu trú (`CHECKED_IN`, hỗ trợ gia hạn bù quá hạn) và check-out vật lý.
- **Dịch vụ, Thu ngân (Folio) & VietQR**: ghi nhận đơn dịch vụ trong kỳ lưu trú, sổ công nợ bất biến (`DEBIT`/`CREDIT`), thu tiền mặt/chuyển khoản, tạo mã VietQR động theo cấu hình tài khoản ngân hàng của từng khách sạn, hoàn tiền thủ công có lý do, quyết toán đơn hủy/`NO_SHOW` và đóng sổ.
- **Vận hành Buồng phòng, Bảo trì & Kho vật tư**: bảng Kanban dọn phòng, định mức vật tư chuẩn bị phòng, phiếu sự cố & khóa phòng bảo trì, nhập/xuất/kiểm kê kho vật tư, quản lý nhà cung cấp và thanh toán/đảo bút toán nhà cung cấp.
- **Tổng quan điều hành & Báo cáo**: Dashboard phân theo vai trò (gồm lịch nhận/trả phòng 7 ngày dạng biểu đồ cột), báo cáo doanh thu, công suất (ADR/RevPAR), thu chi, công nợ, đặt phòng, vận hành và chi mua vật tư theo ngày hoặc tháng.

---

## Công nghệ sử dụng

| Thành phần | Công nghệ & thư viện chính |
| --- | --- |
| **Backend** | Node.js (`>=22.13` trong nhánh 22 hoặc `>=24`), Express 5, TypeScript, Prisma 7 (`@prisma/adapter-mariadb`), MySQL `8.0.16+` / TiDB Cloud, Zod 4, Argon2, Jose (JWT), Helmet, VietQR, Swagger UI / OpenAPI, Vitest, Supertest |
| **Frontend** | React 19, TypeScript, Vite 8, Ant Design 6, TanStack Query 5, React Router 7, Axios, Zustand 5, Recharts 3, Day.js, Oxlint, Node built-in test runner |

---

## Cấu trúc thư mục

```text
innvyra-pms/
├── backend/                # Express + TypeScript + Prisma REST API (chi tiết: backend/README.md)
│   ├── prisma/             # schema.prisma, migrations SQL và seed mẫu
│   ├── scripts/            # CLI migrate, inspect DB, seed multi-hotel demo, tạo admin
│   ├── src/
│   │   ├── config/         # Kiểm tra env, CORS và OpenAPI spec
│   │   ├── middlewares/    # Authenticate, authorize role, CSRF, error handler, validate
│   │   └── modules/        # 16 module nghiệp vụ (auth, hotel, reservations, stays, billing, ...)
│   └── tests/              # Unit tests, HTTP tests và MySQL integration tests
├── frontend/               # React + TypeScript + Vite web app (chi tiết: frontend/README.md)
│   ├── src/
│   │   ├── api/            # Axios client và API modules
│   │   ├── auth/           # Quản lý phiên đăng nhập khách sạn & Platform
│   │   ├── components/     # Responsive components, biểu đồ Recharts, modal thanh toán/khách
│   │   ├── layouts/        # Khung giao diện và điều hướng phân quyền
│   │   ├── pages/          # Các màn hình nghiệp vụ theo từng phân hệ
│   │   ├── routes/         # Khai báo route và phân quyền truy cập
│   │   └── utils/          # Xử lý ngày giờ khách sạn, công nợ, lịch phòng, sắp xếp
│   ├── tests/              # Unit tests cho logic frontend
│   └── netlify.toml        # Cấu hình build và proxy /api/* khi deploy tĩnh
└── doc/                    # Tài liệu cài đặt, nghiệp vụ, phân tích hệ thống và sơ đồ draw.io
```

---

## Khởi chạy nhanh

Xem hướng dẫn đầy đủ biến môi trường, tạo khóa bảo mật và tài khoản demo trong [doc/CAI_DAT_VA_CHAY.md](doc/CAI_DAT_VA_CHAY.md) và [doc/DATABASE_MULTI_HOTEL_LOCAL.md](doc/DATABASE_MULTI_HOTEL_LOCAL.md).

### 1. Yêu cầu môi trường

- **Node.js**: bản `22.13+` (nhánh 22) hoặc `24+`.
- **Database**: MySQL `8.0.16+` (hoặc TiDB Cloud) với tài khoản có quyền tạo/cập nhật schema.

### 2. Cài đặt và chạy Backend (`http://localhost:3000`)

Chạy các lệnh PowerShell sau từ thư mục gốc của dự án:

```powershell
cd backend
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Điền tối thiểu `DATABASE_URL`, `JWT_ACCESS_SECRET`, `GUEST_ENCRYPTION_KEY`, `GUEST_HASH_KEY` và `FRONTEND_URL` trong `backend/.env` theo hướng dẫn ở [`.env.example`](backend/.env.example), sau đó chọn một trong hai cách chuẩn bị database:

- **Khởi tạo DB demo đa khách sạn trên MySQL local:**

```powershell
npm run prisma:generate
npm run db:seed:multi -- --database innvyra_demo --activate
npm run db:check:multi
```

- **Áp dụng migration lên schema đã chuẩn bị sẵn:**

```powershell
npm run prisma:validate
npm run prisma:generate
npm run db:inspect
npm run db:migrate
```

Khởi chạy server phát triển:

```powershell
npm run dev
```

- API endpoint: `http://localhost:3000/api/v1`
- Health check: `http://localhost:3000/health`
- Tài liệu API: [Swagger UI](http://localhost:3000/api-docs) | [OpenAPI JSON](http://localhost:3000/api-docs/openapi.json)

### 3. Cài đặt và chạy Frontend (`http://localhost:5173`)

Mở terminal mới từ thư mục gốc của dự án:

```powershell
cd frontend
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Đặt địa chỉ API trong `frontend/.env` (dùng nhất quán `localhost` hoặc `127.0.0.1` khớp với backend):

```dotenv
VITE_API_URL=http://localhost:3000/api/v1
```

Khởi chạy giao diện phát triển:

```powershell
npm run dev
```

| Khu vực | Đường dẫn | Thông tin đăng nhập |
| --- | --- | --- |
| PMS khách sạn | `/login` | Tài khoản nhân viên khách sạn |
| Quản trị Platform | `/platform/login` | Tài khoản quản trị Innvyra |

---

## Kiểm thử và đóng gói

| Phạm vi | Lệnh | Ghi chú |
| --- | --- | --- |
| **Backend** | `npm run typecheck` | Generate Prisma Client và kiểm tra TypeScript (`tsc --noEmit`) |
| **Backend** | `npm run lint` | Chạy ESLint (`--max-warnings 0`) |
| **Backend** | `npm test` | Chạy Vitest (tự bỏ qua các suite MySQL nếu thiếu DB test) |
| **Backend** | `npm run test:mysql` | Chạy suite tích hợp MySQL trên schema `_test` loopback (`TEST_DATABASE_URL`) |
| **Backend** | `npm run build` | Biên dịch ra `dist/src/server.js` (chạy bằng `npm run start`) |
| **Frontend** | `npm test` | Chạy toàn bộ unit test bằng Node test runner |
| **Frontend** | `npm run lint` | Kiểm tra mã nguồn bằng Oxlint |
| **Frontend** | `npm run build` | Kiểm tra TypeScript và đóng gói bản tĩnh vào `frontend/dist/` (`npm run preview` để xem thử) |

---

## Tài liệu chi tiết

### Cài đặt & Kiến trúc
- [Mục lục tài liệu dự án](doc/README.md)
- [Cài đặt, cấu hình và vận hành hệ thống](doc/CAI_DAT_VA_CHAY.md)
- [Database local và dữ liệu demo đa khách sạn](doc/DATABASE_MULTI_HOTEL_LOCAL.md)
- [Kiến trúc đa khách sạn, quản trị Platform và thuê bao](doc/MULTI_HOTEL.md)
- [Tài liệu ngắn Backend](backend/README.md) | [Tài liệu ngắn Frontend](frontend/README.md)

### Nghiệp vụ & Phân tích hệ thống
- [Đặt phòng và lưu trú](doc/DAT_PHONG_VA_LUU_TRU.md)
- [Thu ngân, VietQR và quyết toán](doc/THU_NGAN_VA_THANH_TOAN.md)
- [Buồng phòng, bảo trì, kho và nhà cung cấp](doc/VAN_HANH_BUONG_PHONG_BAO_TRI_VA_KHO.md)
- [Báo cáo điều hành và định nghĩa số liệu](doc/BAO_CAO_DIEU_HANH.md)
- [Phân tích yêu cầu hệ thống](doc/PHAN_TICH_YEU_CAU_HE_THONG.md)
- [Danh mục 13 use case và phân quyền](doc/DANH_MUC_UC.md) | [Sơ đồ draw.io](doc/Innvyra.drawio)
