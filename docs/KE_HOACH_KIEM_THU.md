# Kế hoạch kiểm thử — Cờ Tướng 3D trực tuyến

- Dự án: Cờ Tướng 3D, nhóm 23DTHA7 (Jira project CTG)
- Người lập: Trần Quang Khải (CTG-66)
- Phiên bản: 1.0, ngày 22/12/2026

## 1. Mục tiêu

- Kiểm tra mọi chức năng trong phạm vi đồ án chạy đúng trước buổi bảo vệ.
- Phát hiện lỗi sớm và báo cho đúng người phụ trách bằng issue **Bug** trên Jira.
- Có kết quả kiểm thử rõ ràng để đưa vào báo cáo cuối kỳ (CTG-149).

## 2. Phạm vi

| Chức năng | File chính | Người phụ trách code | Cách kiểm thử |
|---|---|---|---|
| Đăng ký, kích hoạt, đăng nhập, quên mật khẩu | `server/auth.js`, `server/db.js` | Nguyễn Quang Khánh | Tự động (`tests/auth.test.js`) + thủ công |
| Tự xóa tài khoản chưa kích hoạt sau 24 giờ | `server/cleanup.js` | Nguyễn Quang Khánh | Thủ công |
| Phòng chơi: tạo, vào, rời, bàn cờ của phòng | `server/rooms.js` | Ngô Ngọc Quốc Hoàng | Tự động + thủ công |
| Đánh online, mất kết nối, đầu hàng, xin hòa | `server/socket.js` | Ngô Ngọc Quốc Hoàng | Tự động + thủ công (2 trình duyệt) |
| Đồng hồ thời gian | `server/clock.js` | Ngô Ngọc Quốc Hoàng | Thủ công |
| Luật cờ: 7 loại quân, chiếu, chiếu bí, tướng đối mặt | `shared/xiangqi.js` | Lê Hữu Nhân | Tự động (`tests/xiangqi.test.js`) |
| Máy chơi cờ: minimax + alpha-beta, 3 mức độ | `shared/ai.js`, `client/js/ai-worker.js` | Trần Quang Khải | Tự động + thủ công |
| Lưu và xem lại lịch sử ván | `server/history.js` | Trần Quang Khải | Tự động + thủ công |
| Giao diện, bàn cờ 3D, hiệu ứng | `client/` | Nguyễn Quốc Nam, Lê Hữu Nhân | Thủ công |

Ngoài phạm vi: kiểm thử tải lớn, bảo mật chuyên sâu, gửi email thật qua SMTP (dùng chế độ demo in link ra màn hình).

## 3. Các mức kiểm thử

1. **Kiểm thử đơn vị:** từng hàm luật cờ và AI, chạy bằng `node --test`.
2. **Kiểm thử API:** gọi thẳng các API đăng ký, đăng nhập, phòng chơi, lịch sử trên server chạy thử với dữ liệu tạm.
3. **Kiểm thử tích hợp:** luồng đầy đủ đăng ký → tạo phòng → đánh online → lưu lịch sử (`tests/integration.test.js`, IT-01 đến IT-06).
4. **Kiểm thử thủ công trên giao diện:** thao tác trên trình duyệt theo bảng test case, ghi Đạt / Không đạt.

## 4. Bộ test và môi trường

- Công cụ: `node:test` và `node:assert` có sẵn trong Node.js 18 trở lên, không cần cài thêm thư viện test.
- Lệnh trong `package.json`: `"test": "node --test"`. Lệnh này tự tìm và chạy **mọi file `*.test.js`** trong dự án, nên ai thêm file test mới cũng không phải sửa `package.json`.
- Chạy toàn bộ: `npm install` (một lần) rồi `npm test`. Chạy một file: `node --test tests/<ten-file>.test.js`.
- Mỗi lần chạy test dùng file dữ liệu tạm (biến `DATA_FILE`), không đụng vào `data/db.json` thật.
- Trình duyệt kiểm thử thủ công: Chrome và Edge bản mới nhất.

| Nhóm test | File test | Jira |
|---|---|---|
| Luật cờ | `tests/xiangqi.test.js` | CTG-50, CTG-84, CTG-90, CTG-96 |
| AI | `tests/xiangqi.test.js` (phần AI) | CTG-50, CTG-139 |
| API tài khoản | `tests/auth.test.js` | CTG-72 |
| API phòng chơi, online, lịch sử | `tests/rooms.test.js`, `tests/history.test.js` (sẽ thêm) | CTG-139 |
| Tích hợp | `tests/integration.test.js` | CTG-7 |

## 5. Quy ước đặt tên test case

Mỗi test case có mã dạng **`TC-<NHÓM>-<số 2 chữ số>`**, và tên test trong code bắt đầu bằng đúng mã đó để khi test hỏng biết ngay là case nào.

| Nhóm | Mã | Ví dụ |
|---|---|---|
| Luật cờ | `TC-LC` | `TC-LC-01: Tướng chỉ đi trong cung` |
| Máy chơi cờ | `TC-AI` | `TC-AI-01: AI ăn Xe treo` |
| Đăng ký | `TC-DK` | `TC-DK-02: trùng tên đăng nhập bị từ chối` |
| Đăng nhập | `TC-DN` | `TC-DN-04: sai mật khẩu không nhận được token` |
| Quên mật khẩu | `TC-QMK` | `TC-QMK-01: đặt lại mật khẩu` |
| Phòng chơi | `TC-PH` | `TC-PH-01: tạo phòng` |
| Đánh online | `TC-OL` | `TC-OL-01: đi sai lượt bị báo lỗi` |
| Lịch sử ván | `TC-LS` | `TC-LS-01: lưu ván chơi với máy` |
| Tích hợp | `IT` | `IT-01/02: đăng ký → đăng nhập → quên mật khẩu` |

Tên file test: `tests/<ten-chuc-nang>.test.js`, viết thường, không dấu.

## 6. Hướng dẫn viết test cho phần của mình

1. Tạo file `tests/<ten-chuc-nang>.test.js` theo mẫu bên dưới.
2. Mỗi trường hợp là một `test('TC-xx-yy: mô tả', ...)`, dùng `assert` để so kết quả.
3. Chạy `npm test`; tất cả phải báo `ok` trước khi tạo Pull Request.
4. Commit kèm mã Jira, ví dụ `git commit -m "CTG-139 Test phòng chơi"`.
5. Ghi mã test case vào bảng test case của nhóm mình trong thư mục `docs/`.

Mẫu test hàm thường (luật cờ, AI):

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { Xiangqi } from '../shared/xiangqi.js';

test('TC-LC-01: thế cờ ban đầu có 32 quân', () => {
  const g = new Xiangqi();
  assert.equal(g.pieces().length, 32);
});
```

Mẫu test API (chạy server thật với dữ liệu tạm), xem đầy đủ trong `tests/auth.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cotuong-')), 'db.json');
const { startServer } = await import('../server/index.js');
const server = await startServer(0);
const base = `http://127.0.0.1:${server.address().port}`;

test('TC-PH-01: chưa đăng nhập thì không xem được danh sách phòng', async () => {
  const r = await fetch(base + '/api/rooms');
  assert.equal(r.status, 401);
});

test.after(() => { server.close(); setTimeout(() => process.exit(0), 100); });
```

## 7. Lịch kiểm thử

| Hạn | Việc | Jira |
|---|---|---|
| 21/12 | Lập kế hoạch kiểm thử, cài bộ test | CTG-66 |
| 22/12 | Test case đăng ký, đăng nhập, quên mật khẩu | CTG-72 |
| 24/12 | Test luật quân Tướng, Sĩ, Tượng, Xe | CTG-84 |
| 25/12 | Test luật quân Mã, Pháo, Tốt và ăn quân | CTG-90 |
| 26/12 | Test chiếu tướng, chiếu bí và đi lại | CTG-96 |
| 03/01 | Test case AI, phòng chơi, online và lịch sử | CTG-139 |
| 04/01 | Chạy toàn bộ kiểm thử, báo lỗi cho từng người | CTG-144 |
| 05/01 | Báo cáo kết quả kiểm thử | CTG-149 |

## 8. Tiêu chí

**Bắt đầu kiểm thử một chức năng khi:** code của chức năng đó đã merge vào nhánh `main` và `npm install` chạy được.

**Hoàn thành kiểm thử khi:**
- `npm test` chạy được trên `main` và 100% test tự động đạt.
- Tất cả test case thủ công đã chạy và có kết quả.
- Không còn Bug mức Highest hoặc High chưa sửa; Bug còn lại được ghi rõ trong báo cáo.

## 9. Quy trình báo lỗi

1. Khi một test không đạt, tạo issue loại **Bug** trên Jira (project CTG).
2. Tiêu đề: `[Mã test case] Mô tả ngắn`, ví dụ `[TC-DN-04] Sai mật khẩu vẫn đăng nhập được`.
3. Nội dung: các bước làm lại, kết quả mong đợi, kết quả thực tế, ảnh chụp hoặc log nếu có.
4. Assignee là người phụ trách file bị lỗi (xem mục 2). Liên kết Bug với việc kiểm thử bằng **Link work item**.
5. Người phụ trách sửa xong thì chuyển Bug sang Done; người kiểm thử chạy lại test để xác nhận.

| Mức độ | Ý nghĩa |
|---|---|
| Highest | Không chạy được server hoặc mất dữ liệu |
| High | Chức năng chính sai (đăng nhập, đánh cờ, lưu ván) |
| Medium | Sai một trường hợp phụ, có cách khác để dùng |
| Lowest | Lỗi hiển thị, chính tả |

## 10. Rủi ro và cách xử lý

| Rủi ro | Cách xử lý |
|---|---|
| Đến 22/12, `server/auth.js`, `server/db.js`, `server/cleanup.js`, `server/mailer.js` chưa có trên `main` nên server chưa khởi động được; `tests/integration.test.js` và `tests/auth.test.js` báo lỗi thiếu module | Nhắc Nguyễn Quang Khánh đẩy code lên sớm; trong lúc chờ, chạy trước test luật cờ và AI (13/13 đạt) |
| Đến 22/12, giao diện (`client/index.html`, `client/css/style.css`, `client/js/app.js`, `client/js/board3d.js`, `client/js/api.js`) chưa có trên `main` nên chưa kiểm thử thủ công trên trình duyệt được | Nhắc Nguyễn Quốc Nam đẩy code lên trước đợt kiểm thử 04/01 (CTG-144) |
| Code nộp sát hạn, không kịp test | Mỗi người merge code ít nhất 2 ngày trước hạn kiểm thử tương ứng |
| Thành viên sửa code sau khi đã test | Chạy lại `npm test` trước mỗi lần merge Pull Request |
| Lỗi đã biết: `POST /api/history` tin kết quả thắng do client gửi khi ván chưa kết thúc | Tạo Bug, giao cho Trần Quang Khải sửa |
