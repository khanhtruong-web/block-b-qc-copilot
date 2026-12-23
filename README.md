# Block B Piping QC Copilot (P02-A & P05-A Mobile PWA)

Ứng dụng Mobile PWA + File HTML Độc Lập hỗ trợ **QC Piping Inspector** kiểm tra **Line Check (`P02-A`)**, **Re-Instatement (`P05-A`)**, **Bolt Torque / Tensioning**, **Pipe Supports**, **GRE A12 Fire Protection (`PSX-111` / `RP-10` / `Flange Cover`)** và soi **Test Pack PDF bằng Gemini AI Online** cho dự án **Vietnam Block B CPP Topside (PQPOC / MPC)**.

---

## Tính năng chính

1. **Nạp Test Pack PDF & AI Online (Gemini Multimodal)**:
   - Bóc tách tự động trang bìa, **P01-A Spool Index**, **CPPT Line List**, **P&ID**, **ISO Drawings**, **Bolt Tightening Summary (P-05A)** và **Pipe Support Schedule (STD / SPS)** ngay trên điện thoại (IndexedDB Offline).
   - Khi có mạng: gửi ảnh chụp trang P&ID và ISO gắn cờ lên **Gemini 2.5 Flash/Pro** để đọc nét đánh dấu đỏ (red-line), đám mây thay đổi **PRO-MOC**, ranh giới thử áp và hỏi đáp Senior QC trực tiếp.
   - Nạp sẵn 2 gói dữ liệu thực tế: `TP-CPPT-80-04-FW-001-V` (Spec `A10`, 148 trang) và `TP-CPPT-82-01-FW-001-V` (Spec `A12`, 43 trang).
2. **Guided Checksheet `P02-A` (20 mục) & `P05-A` (16 mục)**:
   - Hai chế độ **Theo Checksheet P02-A / P05-A** và **Đi bộ theo từng ISO**, gắn sẵn **7 Bẫy Junior Inspector** (vật liệu lai GRE + Cu-Ni 90/10, bích FF vs RF, tháo Y-Strainer/RO/Nozzle, Ball Valve 50%, A12 Flange Cover...).
3. **Tra cứu Lực Siết Bích, Pipe Supports & Cổng Chống Cháy A12**:
   - Calculator lực siết GRE (`50006-00 p.26`) & Metallic (`50010-00 App. 7` / `ASME PCC-1` / Atlas Copco Tensioner), bảng màu bulong RAL, định mức Kit `PSX-111` (>= 7mm) / `RP-10` (>= 2mm) và nhật ký WFT Gate.
4. **Kết nối Hệ sinh thái Web Field App**:
   - **Map 3D Piping**: [https://bb1-3d-piping.vercel.app/](https://bb1-3d-piping.vercel.app/)
   - **OPS Findings & Action Tracking**: [https://ops-findings-app.vercel.app/?tab=summary](https://ops-findings-app.vercel.app/?tab=summary)
   - Tự động copy Tag/Line/Test Pack vào clipboard để dán tra cứu tức thì.
5. **Xuất Hồ Sơ Chuẩn Font `Arial` & Tải File `.html` Độc Lập**:
   - Xuất **Checksheet PDF P02-A / P05-A**, **Excel `.xlsx` (4 sheets)**, **JSON Backup**.
   - Nút **Tải File HTML Độc Lập (`.html`)** ngay trên Header & Tab 5, hoặc tải trực tiếp bản dựng sẵn tại [`/block-b-qc-standalone.html`](./public/block-b-qc-standalone.html).

---

## Cài đặt PWA vào Điện Thoại

Ứng dụng đã cấu hình đầy đủ Web App Manifest (`/manifest.json`), bộ icon PNG (`192x192`, `512x512`, `maskable`, `apple-touch-icon.png`) và Service Worker (`/sw.js`) hỗ trợ **Offline Navigation**:

- **Android (Chrome / Edge / Samsung Internet)**: Mở URL Vercel của app -> Bấm nút **Cài App / PWA** ở góc trên (hoặc dấu `⋮` -> **Cài đặt ứng dụng**).
- **iPhone / iPad (Safari)**: Mở URL Vercel bằng **Safari** -> Bấm nút **Chia sẻ (Share)** -> Chọn **Thêm vào MH chính (Add to Home Screen)** -> **Thêm (Add)**.

---

## Triển khai lên Vercel (`khanh-truong`)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fkhanhtruong-web%2Fblock-b-qc-copilot&env=GEMINI_API_KEY&project-name=block-b-qc-copilot)

Hoặc deploy thủ công từ Dashboard Vercel ([vercel.com/khanh-truong](https://vercel.com/khanh-truong)):
1. Chọn **Add New... -> Project** -> Import repository `khanhtruong-web/block-b-qc-copilot`.
2. **Framework Preset**: Next.js (Root Directory để mặc định `./`).
3. **(Tùy chọn) Environment Variables**: Thêm `GEMINI_API_KEY` (hoặc để trống và nhập trực tiếp trên từng máy ở Tab 5).
4. Bấm **Deploy**. Sau khi deploy xong:
   - App PWA chạy tại đường dẫn chính `/`
   - Link tải trực tiếp file HTML độc lập chạy tại `/block-b-qc-standalone.html`

---

## Chạy Local Development

```bash
npm install
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000).
