# Cờ Tướng 3D trực tuyến — Nhóm 23DTHA7

Đồ án môn **Quản lý dự án CNTT**. Game cờ tướng 3D chạy trên trình duyệt, có:

- 7 loại quân **dựng bằng Blender** theo ảnh mẫu: đế trống có huy hiệu chữ Hán, bệ mây, tượng quan áo bào, tháp gạch cắm cờ, ngựa chồm, thần công bánh gỗ, lính giáp cầm giáo; phe Đỏ và phe Đen (xanh than) viền vàng
- **Tượng quay mặt về phía đối thủ**, huy hiệu chữ quay về phía người cầm quân
- **Hiệu ứng kết liễu** khi ăn quân: quân tấn công bật nhảy (Pháo thì bắn đạn), quân bị ăn vỡ tung, cầu lửa, sóng xung kích, rung camera, chậm thời gian
- **Chiếu tướng**: vòng đỏ nhấp nháy + tiếng cồng · **Chiếu bí**: camera lao tới Tướng thua, cột sáng giáng xuống, Tướng ngã và nổ tung
- Chơi với máy (3 mức: Dễ / Trung bình / Khó), hai người một máy (có đồng hồ), đánh online theo phòng
- Đăng ký, kích hoạt qua email, đăng nhập JWT, quên mật khẩu, tự xóa tài khoản chưa kích hoạt sau 24 giờ
- Lưu và xem lại lịch sử ván đấu

## Chạy thử

Cần **Node.js 18 trở lên**.

```bash
npm install
npm start
```

Mở **http://localhost:3000**. Muốn đánh online với bạn trong cùng mạng: bạn kia mở `http://<IP-máy-bạn>:3000`.

- Chưa cấu hình email thì link kích hoạt / đặt lại mật khẩu hiện ngay trên màn hình và in ra console (chế độ demo).
- Gửi email thật: đặt biến môi trường `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (Gmail: dùng App Password).
- Dữ liệu lưu ở `data/db.json`.

Chạy kiểm thử (13 test luật cờ + AI, 3 test tích hợp):

```bash
npm test
```

Bày một thế cờ để thử hiệu ứng chiếu bí: mở game, nhấn F12 → Console, gõ
`__thu('4k3h/R8/9/9/9/9/9/9/9/3K4R w')` rồi đi Xe phải từ góc dưới lên ăn Mã.

## Bộ quân chính: mô hình Tripo (AI tạo từ ảnh mẫu)

`client/models/pieces_tripo.glb` (~7 MB) chứa 14 quân (7 loại × 2 phe) có texture, tách từ mô hình Tripo
`chinese_chess_pieces_3d_model.fbx` (cả bộ dính liền trên bục gỗ) bằng script `blender/tach_quan_tripo.py`:
khớp đường tròn tìm tâm đế từng quân → cắt bỏ bục → bỏ mảnh vụn → đưa về gốc, chuẩn kích thước →
giảm còn ~15 nghìn mặt/quân → đệm mép texture cho khỏi lem màu → xuất GLB nén Draco.
Game ưu tiên bộ này; nếu thiếu file thì dùng bộ dựng bằng code (bên dưới), cuối cùng là bộ hình khối cơ bản.

## Mô hình quân cờ bằng Blender (dự phòng)

File `blender/make_pieces.py` dựng toàn bộ 7 loại quân bằng code Python của Blender
(Skin modifier cho thân người và ngựa, xoay biên dạng cho áo bào, nòng pháo, tháp; voxel remesh cho bệ mây;
Bevel/Subdivision/Decimate), rồi xuất ra `client/models/pieces.glb` (nén Draco, ~0,5 MB). Game tự đổi màu Đỏ / Đen theo tên vật liệu.

Muốn sửa dáng quân: mở Blender → tab **Scripting** → mở file `blender/make_pieces.py` → bấm **Run Script**,
hoặc chạy bằng dòng lệnh:

```bash
blender -b -P blender/make_pieces.py               # chỉ xuất pieces.glb
blender -b -P blender/make_pieces.py -- --render   # thêm ảnh xem trước blender/preview.png
```

Nếu thiếu file `pieces.glb`, game tự dùng mô hình dự phòng dựng bằng Three.js trong `client/js/pieces3d.js`.

## Phân công file theo từng người

Mỗi file đều có phần đầu ghi **người phụ trách** và **mã task Jira** (project CTG).

| Thành viên | File | Nội dung | Jira |
|---|---|---|---|
| **Phạm Duy Khánh** (PM) | `server/index.js` | Khởi động server, ghép các module | CTG-7 |
| | `server/config.js` | Cấu hình chung (cổng, JWT, email, thời gian) | CTG-7 |
| | `tests/integration.test.js` | Kiểm thử tích hợp IT-01 → IT-06 | CTG-7 |
| | `README.md`, `package.json` | Hướng dẫn, khai báo dự án | CTG-8 |
| **Nguyễn Quang Khánh** | `server/db.js` | Cơ sở dữ liệu (file JSON): users, games | CTG-11 |
| | `server/auth.js` | API đăng ký, kích hoạt, đăng nhập JWT, quên/đặt lại mật khẩu | CTG-12, 16, 17 |
| | `server/mailer.js` | Gửi email kích hoạt, đặt lại mật khẩu | CTG-12, 17 |
| | `server/cleanup.js` | Tự xóa tài khoản chưa kích hoạt sau 24 giờ | CTG-14 |
| **Ngô Ngọc Quốc Hoàng** | `server/rooms.js` | API tạo / vào / rời phòng, trả bàn cờ của phòng | CTG-20, 21 |
| | `server/socket.js` | Socket.IO: truyền nước đi, mất kết nối, đầu hàng, xin hòa | CTG-25, 26, 27 |
| | `server/clock.js` | Đồng hồ thời gian phía server | CTG-29 |
| **Lê Hữu Nhân** | `shared/xiangqi.js` | Engine luật cờ: 7 loại quân, chiếu, chiếu bí, tướng đối mặt | CTG-33, 36–44 |
| | `blender/tach_quan_tripo.py` | Tách 14 quân từ mô hình Tripo → `client/models/pieces_tripo.glb` | CTG-33 |
| | `blender/make_pieces.py` | Dựng 7 loại quân bằng code Blender (bộ dự phòng) | CTG-33 |
| | `client/js/pieces3d.js` | Nạp mô hình Blender, tô màu theo phe, mô hình dự phòng | CTG-33 |
| | `client/js/effects.js` | Hiệu ứng kết liễu, chiếu tướng, chiếu bí, âm thanh | CTG-43, 44 |
| **Nguyễn Quốc Nam** | `client/index.html` | Khung giao diện các màn hình | CTG-13, 18, 22, 30 |
| | `client/css/style.css` | Giao diện tông sơn mài đỏ – vàng | CTG-13, 18, 22, 30, 34 |
| | `client/js/app.js` | Đăng nhập/đăng ký, sảnh chờ, các chế độ chơi, đồng hồ | CTG-13, 18, 22, 30 |
| | `client/js/board3d.js` | Bàn cờ 3D, chọn quân, gợi ý nước đi, hoạt cảnh | CTG-34 |
| | `client/js/api.js` | Gọi API, lưu phiên đăng nhập | CTG-13, 18 |
| **Trần Quang Khải** | `shared/ai.js` | Máy chơi cờ: minimax + alpha-beta, 3 mức độ | CTG-46, 47 |
| | `client/js/ai-worker.js` | Chạy AI trong Web Worker cho mượt | CTG-46 |
| | `server/history.js` | Lưu và xem lại lịch sử ván | CTG-49 |
| | `tests/xiangqi.test.js` | Test case luật cờ và AI | CTG-50 |

## Cấu trúc

```
cotuong3d/
├── server/        Node.js + Express + Socket.IO
├── shared/        Luật cờ và AI dùng chung cho server và trình duyệt
├── client/        Giao diện web 3D (Three.js), models/pieces.glb
├── blender/       Script Blender dựng quân cờ + ảnh xem trước
├── tests/         Kiểm thử (node --test)
└── data/          Dữ liệu (tự tạo khi chạy)
```

## API chính

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| POST | `/api/auth/register` | Đăng ký `{ username, email, password }` |
| GET | `/api/auth/activate?token=` | Kích hoạt tài khoản |
| POST | `/api/auth/login` | Đăng nhập `{ login, password }` → JWT |
| POST | `/api/auth/forgot` · `/api/auth/reset` | Quên / đặt lại mật khẩu |
| GET · POST | `/api/rooms` | Danh sách phòng · tạo phòng `{ name, minutes }` |
| POST | `/api/rooms/:id/join` · `/leave` | Vào / rời phòng |
| GET | `/api/rooms/:id/board` | Bàn cờ hiện tại của phòng |
| GET | `/api/history` · `/api/history/:id` | Lịch sử ván của tôi · chi tiết 1 ván |

Sự kiện Socket.IO: `room:enter`, `move`, `resign`, `draw:offer`, `draw:answer` (client gửi) ·
`state`, `moved`, `gameover`, `draw:offered`, `opponent:away`, `opponent:back` (server gửi).
