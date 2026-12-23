# Block B Piping QC

App chạy trên điện thoại cho inspector phía chủ đầu tư đi nghiệm thu **line check (P02-A)** và **reinstatement (P05-A)**. Nạp PDF test pack, bấm vào bất kỳ vị trí nào trên bản vẽ ISO để đối chiếu vật tư BOM và mục kiểm với thực tế.

Mở thẳng, không cần đăng nhập: https://block-b-qc-copilot.vercel.app

Copyright © 2026 PQPOC Piping Team. All rights reserved.

## Dùng ngoài công trường

1. **Chuẩn bị ở văn phòng.** Mục *Gói* → *Nạp gói test pack*, chọn PDF hoặc `.qcpack`. App đọc hồ sơ rồi dựng sẵn ảnh bản vẽ. Chờ dòng "Bản vẽ đã sẵn sàng dùng khi mất mạng". Support 00003-00, piping class 00002-00, van 00001-00 và lực siết 50010-00 có sẵn trong app. Hình bản vẽ gốc của 00003-00 và 00002-00 mở được khi máy có mã đội: mở app một lần bằng *link đội* là xong. Bấm *Tải hết để dùng khi mất mạng* trước khi ra giàn.
2. **Chia cho đội.** *Gửi cho đội* tạo một file `.qcpack`. Điện thoại khác nạp file đó là dùng được ngay, không phải đọc lại PDF.
3. **Đi tuyến.** *Kiểm tiếp* mở đúng ISO còn dở, hoặc mục *ISO* → chọn bản vẽ → chạm mối bích, mối nối, van, support, cờ đỏ hoặc dòng BOM. Chọn P02-A hay P05-A ở góc trên.
   - Support: hiện đúng loại theo tài liệu chuẩn, phải hàn hay không hàn đế, chiều cao, khe, bản vẽ chuẩn. Support làm riêng (XP…-SPS-…) không có trong 00003-00: app đọc tờ Special Pipe Support Detail trong gói, hiện thép, chiều dài, cao độ TOS và mở đúng tờ.
   - Van, gasket, bulong: so với piping class và P&ID; bulong kèm màu lớp phủ phải thấy.
   - Chữ bất kỳ trên ISO, P&ID, line list (số line, khung tên, note, toạ độ): bấm để đối chiếu với các tài liệu khác trong gói.
   - *Chụp tag*: đọc nhãn in trên ống hoặc mã QR trên bản in ISO để mở đúng vị trí và kiểm Rev. Tag viết tay thì gõ số.
4. **Ghi kết quả.** ✓ đạt, ✕ không đạt, hoặc *Không áp dụng*. Có ✕ thì nút chính đổi thành *Lập punch*. Bảng kiểm kéo lên xuống được ba nấc.
5. **Chốt form.** Mục *Checklist* cộng dồn kết quả từ ISO vào từng mục của form. Còn lỗi thì không chốt OK được.
6. **Xuất.** Mục *Báo cáo* → báo cáo P02-A, P05-A kèm ảnh hiện trường (in hoặc lưu PDF) và Excel.

Hai người cùng kiểm một gói: gửi `.qcpack` cho nhau rồi nạp lại. Người sau đã xem kết quả của người trước rồi sửa thì lấy lần sửa. Hai người kiểm cùng vị trí mà không biết nhau thì giữ cả hai, mục nào có người báo lỗi vẫn là lỗi.

ISO lên Rev mới: kết quả ghi ở Rev cũ không còn tính là đạt, app nhắc kiểm lại.

## Dữ liệu

PDF, bản vẽ, tài liệu chuẩn, kết quả và ảnh chỉ nằm trong bộ nhớ của máy (IndexedDB). Không có máy chủ lưu trữ. Đọc chữ và mã QR trên ảnh chạy ngay trên máy. Phần duy nhất gửi dữ liệu ra ngoài là *Hỏi AI* (Google Gemini) và chỉ chạy khi người dùng bấm.

Hồ sơ dự án có dấu CONFIDENTIAL: không commit PDF hay `.qcpack` vào repo này (`.gitignore` đã chặn). Ảnh hiện trường có tên người ký trên tag cũng không commit.

### Bản vẽ gốc của tài liệu chuẩn

`public/std/p/` chứa ảnh từng trang của 00003-00 (299 trang) và 00002-00 (178 trang), mã hoá AES-GCM. Khoá sinh từ **mã đội** 16 ký tự. Mã đi theo link chia sẻ ở phần sau dấu `#` nên không gửi lên máy chủ, và **không được ghi vào repo**. Link không có mã vẫn dùng được bảng tra, đối chiếu vật tư và gói test, chỉ không mở được hình bản vẽ gốc.

Tài liệu lên Rev mới, hoặc muốn đổi mã:

```bash
STD_CODE=XXXX-XXXX-XXXX-XXXX python3 scripts/std-pages.py sup-N02=00003-00_N02.pdf pms-N02=00002-00_N02.pdf
```

rồi sửa `DIR`, `HOSTED_REV` trong `src/lib/std-pages.ts` và `BUILTIN` trong `src/lib/db.ts`.

## Phát triển

```bash
npm install
npm run dev        # http://localhost:3000, không có service worker
npm run build && npm start
npm run lint && npm run typecheck
```

`prebuild` chép pdf.js vào `public/pdfjs`, tesseract và zxing vào `public/ocr`. `postbuild` sinh `public/sw.js` với danh sách file của đúng bản build để app chạy offline từ lần mở đầu. Vercel tự deploy khi push lên `main`.

| Phần | File |
| --- | --- |
| Đọc PDF, phân loại trang, P-05A, P01-A, P&ID | `src/lib/pdf-parser.ts`, `src/lib/pdf-session.ts` |
| Bóc callout ISO, nối với BOM và điểm thật trên ống | `src/lib/iso-parser.ts` |
| Mục kiểm cho từng loại vị trí, kèm điều khoản | `src/lib/iso-checks.ts` |
| So chéo ISO, P-05A, BOM, P&ID, P01-A, support | `src/lib/cross-check.ts` |
| Loại support, quy tắc hàn, bảng kích thước đọc từ STD 00003-00 | `src/lib/support-standard.ts`, `src/lib/support-schedule.ts`, `src/data/support-codes.ts`, `public/std/` |
| Tờ SPS trong gói test: thép, cao độ, ống nằm trên support | `src/lib/sps.ts` |
| Ảnh tài liệu chuẩn mã hoá, mã đội | `src/lib/std-pages.ts`, `scripts/std-pages.py` |
| Yêu cầu van theo SPC 00001-00 | `src/data/valve-standard.ts` |
| Lực siết: chọn đúng bảng theo loại bích, gasket, mác bulong | `src/lib/torque.ts`, `src/data/bolting.ts` |
| Tiến độ và kết quả còn hiệu lực theo Rev | `src/lib/progress.ts` |
| Piping class, van, gasket, bulong đọc từ SPC 00002-00 | `src/lib/piping-class.ts`, `src/lib/spec-check.ts`, `public/std/` |
| Tra chéo chữ bất kỳ | `src/lib/lookup.ts` |
| Chụp tag: đọc chữ, QR, so gần đúng | `src/lib/ocr.ts`, `src/lib/find-tag.ts`, `src/components/ScanPanel.tsx` |
| Màu bulong, băng màu theo hệ thống | `src/data/colour-codes.ts` |
| Dựng sẵn ảnh bản vẽ chạy nền | `src/lib/prepare.ts` |
| Nội dung form P02-A, P05-A, bảng GRE | `src/data/project-standards.ts` |
| Màn hình ISO | `src/components/iso/` |

Không có biến môi trường. App công khai nên máy chủ không giữ key Gemini; ai muốn dùng *Hỏi AI* thì nhập key của mình trong app.
