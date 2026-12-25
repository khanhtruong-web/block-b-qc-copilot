# Block B Piping QC

App chạy trên điện thoại cho inspector phía chủ đầu tư đi nghiệm thu **line check (P02-A)** và **reinstatement (P05-A)**. Nạp PDF test pack, app liệt kê từng vị trí theo chiều đi của ống trên ISO, so ISO với P&ID, và viết sẵn punch cho chỗ sai.

Mở thẳng, không cần đăng nhập: https://block-b-qc-copilot.vercel.app

Copyright © 2026 PQPOC Piping Team. All rights reserved.

## Dùng ngoài công trường

1. **Chuẩn bị ở văn phòng.** Mục *Gói* → *Nạp gói test pack*, chọn PDF hoặc `.qcpack`. App đọc hồ sơ, so ISO với P&ID, rồi dựng sẵn ảnh bản vẽ. Chờ dòng "Bản vẽ đã dựng xong, sẵn sàng dùng offline". Không có mật khẩu hay mã nào phải gõ: máy có gói test của dự án thì bản vẽ gốc 00003-00 và 00002-00 tự mở.
2. **Chia cho đội.** *Gửi đội* tạo một file `.qcpack`. Điện thoại khác nạp file đó là dùng được ngay, không phải đọc lại PDF.
3. **Đi tuyến cùng bản in của nhà thầu.** Mở một ISO là thấy danh sách đi dọc ống, mỗi vị trí một dòng. Chọn P02 hay P05 ở góc trên.
   - **Cờ đỏ là chỗ gói test kết thúc.** Đoạn ống ngoài cờ phủ xám, ghi *Gói test khác kiểm*: bấm vào vẫn tra cứu được nhưng không phải kiểm và không tính vào tiến độ. Valve nằm giữa hai cờ vẫn kiểm khi reinstatement và vẫn so với P&ID.
   - Dòng đầu hỏi bản in của nhà thầu có đúng Rev không.
   - Đúng bấm ✓. Sai bấm ✕: form punch mở ra với các lỗi hay gặp của vị trí đó, chọn lỗi là có câu punch.
   - Gõ số in trên giấy (FLJ, STD, SPS, valve, joint 12) để tới đúng dòng, hoặc chạm thẳng vào bản vẽ.
   - *Còn lại đạt hết* ghi đạt cho phần đã xem xong. Cờ đỏ, thứ phải tháo và chỗ sai khác hồ sơ không gom được, phải bấm riêng.
   - Bấm tên vị trí để xem vật tư ISO, màu bolt, lực siết, bản vẽ support, SPS. Punch, ảnh, P&ID và 3D nằm sẵn trên một hàng nút.
4. **So ISO với P&ID.** Dòng *ISO khớp P&ID* trên mỗi ISO, nút *P&ID* của mỗi vị trí, hoặc chạm thiết bị trên trang P&ID đều mở hai bản vẽ cạnh nhau. App so hai chiều: số line, valve (tag, loại, size, trạng thái khoá), instrument, open end (vent, drain, blind flange), slope 1:100, reducer và tie-in. Chỗ một bên có một bên không thì có nút *Lập punch* với câu viết sẵn, ví dụ *Add vent 1" line … on PQ-…-PID-…*.
   - **Trên P&ID, chỉ phần tô màu của gói này mới tính.** App đi từ nhãn số gói (`TP-CPPT-…`) theo mũi tên tới ống được tô, rồi đi dọc nét cùng màu. Tờ chỉ có một gói mà tô bằng hai cỡ bút cùng màu thì lấy cả hai. Tờ tô nhiều gói thì chỉ lấy phần của gói đang kiểm; không nhận ra được thì app ghi *cần xem*, không kết luận.
   - Valve thuộc gói khi nét tô chạy qua nó, hoặc nó nằm giữa hai cờ. Thiết bị có khung tag thuộc gói khi đường dẫn của nó chỉ vào ống được tô; tag chỉ in gần ống thì không tính. Hết nét tô, qua cờ đỏ là của gói khác: bấm vào vẫn tra cứu được.
5. **Chốt form.** Mục *Checklist* cộng dồn kết quả từ ISO vào từng mục của form. Còn lỗi thì không chốt OK được.
6. **Xuất.** Mục *Báo cáo* → báo cáo P02-A, P05-A kèm ảnh hiện trường (in hoặc lưu PDF) và Excel, có bảng *ISO vs PID*.

Hai người cùng kiểm một gói: gửi `.qcpack` cho nhau rồi nạp lại. Người sau đã xem kết quả của người trước rồi sửa thì lấy lần sửa. Hai người kiểm cùng vị trí mà không biết nhau thì giữ cả hai, mục nào có người báo lỗi vẫn là lỗi.

ISO lên Rev mới: kết quả ghi ở Rev cũ không còn tính là đạt, app nhắc kiểm lại.

App lên bản mới có đọc lại ISO: máy còn PDF gốc thì app tự đọc lại dưới nền, kết quả đã kiểm giữ nguyên. Máy đã xoá PDF, hoặc nhận `.qcpack` xuất từ bản cũ, thì mục *Gói* nhắc nạp lại PDF.

### Map 3D cập nhật thì app không phải sửa

App không giữ bản chép của trang 3D (bb1-3d-piping.vercel.app). Mỗi lần mở, `public/map3d-bridge.html` lấy đúng trang đang chạy rồi gắn thêm phần đi tới support, valve, ISO, line, spool.

- Trang 3D ra bản mới lúc đang mở: khung tự nạp lại và quay về mục tiêu đang xem.
- Trang 3D đổi tên hàm: app chuyển sang gõ mã vào ô tìm kiếm của trang đó.
- Ghép vào mà lỗi, hoặc cầu nối không trả lời trong 15 giây: app mở thẳng trang 3D gốc.
- Khung chạy ở địa chỉ `block-b-qc-copilot-khanh-truong.vercel.app`, khác địa chỉ của app, nên code của trang 3D không đọc được gói test. Đổi tên project hoặc team trên Vercel thì sửa địa chỉ này trong `public/map3d-bridge.html` và `src/lib/map3d-utils.ts`.

### Lực siết flange GRE

- GRE FF với flange GRE FF: bảng của GRE NOTE.
- GRE FF với flange RF, gasket cao su (Flat Ring): bảng KUKIL INNTOT, chia theo 150#, 300# và độ cứng dưới 75 hay từ 75 Shore A. Mức mặc định là 60 Shore A. Dự án siết không bôi trơn (bolt phủ PTFE) và giữ nguyên số trong bảng.
- GRE với flange Cu-Ni: lấy số của GRE vì GRE chịu lực thấp hơn.
- ISO không cho biết mặt flange bên kia thì app ghi cả hai số để người kiểm nhìn mặt flange mà chọn.

## Dữ liệu

PDF, bản vẽ, tài liệu chuẩn, kết quả và ảnh chỉ nằm trong bộ nhớ của máy (IndexedDB). Không có máy chủ lưu trữ. Đọc chữ và mã QR trên ảnh chạy ngay trên máy. Phần duy nhất gửi dữ liệu ra ngoài là *Hỏi AI* (Google Gemini) và chỉ chạy khi người dùng bấm.

Hồ sơ dự án có dấu CONFIDENTIAL: không commit PDF hay `.qcpack` vào repo này (`.gitignore` đã chặn). Ảnh hiện trường có tên người ký trên tag cũng không commit.

### Bản vẽ gốc của tài liệu chuẩn

`public/std/p/` chứa ảnh từng trang của 00003-00 (299 trang) và 00002-00 (178 trang), mã hoá AES-GCM vì trên mọi trang có câu cấm tiết lộ của PQPOC mà link app thì công khai. Người dùng không phải gõ gì:

- Máy nạp một gói test của dự án thì tự mở. Khoá nằm trong `open.json`, khoá bằng các câu GENERAL NOTES in trên mọi tờ ISO của dự án.
- Link do *Gửi link app cho đội* tạo ra mang khoá ở phần sau dấu `#`, trình duyệt không gửi phần này lên máy chủ.

Máy chưa có gói test nào vẫn dùng được bảng tra support, valve, lực siết, màu sơn. Khoá (`STD_CODE`) và các câu GENERAL NOTES **không được ghi vào repo**.

Tài liệu lên Rev mới, hoặc muốn đổi khoá:

```bash
export STD_CODE=...            # 16 ký tự, giữ ngoài repo
python3 scripts/std-pages.py sup-N02=00003-00_N02.pdf pms-N02=00002-00_N02.pdf
python3 scripts/std-pages.py open=notes.txt   # mỗi dòng một câu GENERAL NOTES
```

rồi sửa `DIR`, `HOSTED_REV` trong `src/lib/std-pages.ts` và `BUILTIN` trong `src/lib/std-builtin.ts`.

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
| Đọc PDF, phân loại trang, P-05A, P01-A, khung tên P&ID | `src/lib/pdf-parser.ts`, `src/lib/pdf-session.ts`, `src/lib/pid-title.ts` |
| Bóc callout ISO, lần leader tới điểm thật trên ống | `src/lib/iso-parser.ts`, `src/lib/iso-leader.ts` |
| Phạm vi gói test theo cờ đỏ | `src/lib/iso-scope.ts` |
| Chọn điểm khi chạm vào bản vẽ | `src/lib/hit.ts` |
| Map 3D: cầu nối tới trang 3D đang chạy | `public/map3d-bridge.html`, `src/components/Map3DDrawer.tsx`, `src/lib/map3d-utils.ts` |
| Mục kiểm cho từng loại vị trí, kèm điều khoản | `src/lib/iso-checks.ts` |
| Gom mục kiểm thành 1 đến 4 dòng, thứ tự đi dọc ống | `src/lib/quick.ts`, `src/lib/walk.ts`, `src/lib/route.ts` |
| Ghi dấu, câu punch viết sẵn | `src/lib/marks.ts`, `src/lib/punch-seed.ts` |
| Lần nét P&ID: line, valve, instrument, open end, slope, reducer; phạm vi gói theo nhãn số gói và nét tô (`scopeLines`) | `src/lib/pid-trace.ts`, `src/lib/pid-map.ts` |
| So ISO với P&ID | `src/lib/pid-compare.ts`, `src/components/PidCompare.tsx` |
| So chéo ISO, P-05A, BOM, P&ID, P01-A, support | `src/lib/cross-check.ts` |
| Loại support, quy tắc hàn, bảng kích thước đọc từ STD 00003-00 | `src/lib/support-standard.ts`, `src/lib/support-schedule.ts`, `src/data/support-codes.ts`, `public/std/` |
| Tờ SPS trong gói test: thép, cao độ, ống nằm trên support | `src/lib/sps.ts` |
| Ảnh tài liệu chuẩn mã hoá, tự mở khi có gói test | `src/lib/std-pages.ts`, `scripts/std-pages.py` |
| Yêu cầu valve theo SPC 00001-00 | `src/data/valve-standard.ts` |
| Lực siết: chọn đúng bảng theo mặt flange, gasket, mác bolt | `src/lib/torque.ts`, `src/data/bolting.ts`, `src/components/RubberTable.tsx` |
| Tiến độ và kết quả còn hiệu lực theo Rev | `src/lib/progress.ts` |
| Piping class, valve, gasket, bolt đọc từ SPC 00002-00 | `src/lib/piping-class.ts`, `src/lib/spec-check.ts`, `public/std/` |
| Tra chéo chữ bất kỳ | `src/lib/lookup.ts` |
| Chụp tag: đọc chữ, QR, so gần đúng | `src/lib/ocr.ts`, `src/lib/find-tag.ts`, `src/components/ScanPanel.tsx` |
| Màu bolt, băng màu theo hệ thống | `src/data/colour-codes.ts` |
| Dựng sẵn ảnh bản vẽ chạy nền | `src/lib/prepare.ts` |
| Nội dung form P02-A, P05-A, bảng GRE | `src/data/project-standards.ts` |
| Màn hình ISO | `src/components/iso/` |

Không có biến môi trường. App công khai nên máy chủ không giữ key Gemini; ai muốn dùng *Hỏi AI* thì nhập key của mình trong app.
