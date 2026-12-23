# Block B Piping QC

App chạy trên điện thoại cho inspector phía chủ đầu tư đi nghiệm thu **line check (P02-A)** và **reinstatement (P05-A)**. Nạp PDF test pack, bấm vào bất kỳ vị trí nào trên bản vẽ ISO để đối chiếu vật tư BOM và mục kiểm với thực tế.

## Dùng ngoài công trường

1. **Chuẩn bị ở văn phòng.** Mục *Gói* → *Nạp Test Pack PDF*. App đọc hồ sơ rồi dựng sẵn ảnh bản vẽ. Chờ dòng "Bản vẽ đã sẵn sàng dùng khi mất mạng".
2. **Chia cho đội.** *Chia sẻ cho đội* tạo một file `.qcpack`. Điện thoại khác chọn *Nạp gói .qcpack* là dùng được ngay, không phải đọc lại PDF.
3. **Đi tuyến.** Mục *ISO* → chọn bản vẽ → chạm mối bích, mối nối, van, support, cờ đỏ hoặc dòng BOM. Chọn P02-A hay P05-A ở góc trên.
4. **Ghi kết quả.** ✓ đạt, ✕ không đạt, N/A. Có ✕ thì *Lập punch* kèm ảnh.
5. **Chốt form.** Mục *Checklist* cộng dồn kết quả từ ISO vào từng mục của form. Còn lỗi thì không chốt OK được.
6. **Xuất.** Mục *Punch* → báo cáo P02-A, P05-A (in hoặc lưu PDF) và Excel.

Hai người cùng kiểm một gói: gửi `.qcpack` cho nhau rồi nạp lại. Mỗi vị trí giữ lần ghi mới nhất.

## Dữ liệu

PDF, bản vẽ, kết quả và ảnh punch chỉ nằm trong bộ nhớ của máy (IndexedDB). Không có máy chủ lưu trữ. Phần duy nhất gửi dữ liệu ra ngoài là *Hỏi AI* (Google Gemini) và chỉ chạy khi người dùng bấm.

Hồ sơ dự án có dấu CONFIDENTIAL: không commit PDF hay `.qcpack` vào repo này (`.gitignore` đã chặn).

## Phát triển

```bash
npm install
npm run dev        # http://localhost:3000, không có service worker
npm run build && npm start
npm run lint && npm run typecheck
```

`prebuild` chép worker, font của pdf.js vào `public/pdfjs`. `postbuild` sinh `public/sw.js` với danh sách file của đúng bản build để app chạy offline từ lần mở đầu. Vercel tự deploy khi push lên `main`.

| Phần | File |
| --- | --- |
| Đọc PDF, phân loại trang, P-05A, P01-A, P&ID | `src/lib/pdf-parser.ts`, `src/lib/pdf-session.ts` |
| Bóc callout ISO, nối với BOM và điểm thật trên ống | `src/lib/iso-parser.ts` |
| Mục kiểm cho từng loại vị trí, kèm điều khoản | `src/lib/iso-checks.ts` |
| So chéo ISO, P-05A, BOM, P&ID, P01-A, support | `src/lib/cross-check.ts` |
| Dựng sẵn ảnh bản vẽ chạy nền | `src/lib/prepare.ts` |
| Nội dung form P02-A, P05-A, bảng lực siết | `src/data/project-standards.ts` |
| Màn hình ISO | `src/components/iso/` |

Biến môi trường tuỳ chọn: `GEMINI_API_KEY` (có thể nhập trong app thay thế).
