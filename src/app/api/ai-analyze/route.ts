import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';

export const maxDuration = 60;

interface PageImageInput {
  page: number;
  kind: string;
  title: string;
  dataUrl: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const headerKey = req.headers.get('x-gemini-api-key')?.trim();
    const apiKey = headerKey || process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          error: 'MISSING_API_KEY',
          message:
            'Chưa có Gemini API Key. Vào tab Cài đặt (hoặc cấu hình GEMINI_API_KEY trên Vercel/.env.local) để bật AI Online đọc nét vẽ P&ID & ISO.',
        },
        { status: 401 }
      );
    }

    const modelName = (body.model as string) || 'gemini-2.5-flash';
    const packSummary = body.packSummary || {};
    const pageImages: PageImageInput[] = Array.isArray(body.pageImages) ? body.pageImages.slice(0, 8) : [];

    const ai = new GoogleGenAI({ apiKey });

    const systemPrompt = `Bạn là Senior QC Piping Inspector 15 năm kinh nghiệm đóng mới giàn công nghệ trung tâm (CPP Topside Platform) dự án Vietnam Block B Gas Project (PQPOC / McDermott-PTSC).
Nhiệm vụ của bạn là đọc dữ liệu bóc tách từ gói Test Pack PDF KÈM HÌNH ẢNH thực tế của các bản vẽ P&ID và ISO được đính kèm để hướng dẫn Junior QC Inspector đi tuyến Line Check (P02-A), Re-Instatement (P05-A), Kiểm soát Lực siết (50010-00 & 50006-00), Support (00003-00) và Chống cháy A12 (WI A12) KHÔNG SÓT BẤT KỲ HẠNG MỤC NÀO.

Quy tắc bắt buộc phải soi kỹ khi nhìn ảnh P&ID và ISO:
1. Ranh giới tô đỏ (Red test boundary), các dòng ghi chú viết tay màu đỏ ("swap", "delete", "connect to line..."), đám mây thay đổi thiết kế PRO-MOC, dấu RLMU.
2. Các khung đỏ "Remove during Hydrotest" (Y-Strainer SPYS, Restriction Orifice RO, Spray Nozzle) hoặc "No Hydrotest" / "FOW only".
3. Trạng thái van trên P&ID: CSO / CSC / LO / LC / NC / NO, Ball valve mở 50% khi thử áp P02-A, trả vị trí + bấm chì khóa khi P05-A.
4. Vật liệu lai trong cùng Spec A10/A12: ống chính GRE (2420 hoặc 2000M-FP-PP-G/B) + nhánh nhỏ Cu-Ni 90/10 (hàn SW, phải check NDT/PMI).
5. Bẫy mặt bích FF vs RF / ron Flat Ring / thiếu FF-RF trên bảng P-05A.
6. Hệ A12: 2000M-FP-PP-G -> PSX-111 (3oz, WFT >= 7mm), 2000M-FP-PP-B -> RP-10 (6oz, WFT >= 2mm), KHÔNG bọc Flange Cover khi P02-A, BẮT BUỘC bọc 100% Flange Cover (Pitt-Char XP) khi P05-A. Không sơn phủ màu lên ống GRE A12 (nhưng Cu-Ni vẫn sơn RAL 3000).
7. Gối đỡ GRE: Rubber Lined, A01, A03, G02, FA phải HÀN đế 6 mm kín chu vi; R03, G07, FG, FGR, FR KHÔNG hàn đế; A02, G05 bắt bulong, bẫy OD ống -FP (+7mm jacket), bịt weep hole bằng mastic (cấm hàn), vát cạnh 2mm.

Trả về JSON đúng schema yêu cầu bằng Tiếng Việt kỹ thuật rõ ràng, ngắn gọn, dễ làm ngoài bãi.`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
      {
        text: `Dữ liệu tóm tắt Test Pack:\n${JSON.stringify(packSummary, null, 2)}\n\nDanh sách hình ảnh bản vẽ P&ID / ISO đính kèm (${pageImages.length} trang): ${pageImages.map((p) => `Trang ${p.page} (${p.kind}: ${p.title})`).join(', ')}. Hãy phân tích thật kỹ hình ảnh và dữ liệu trên.`,
      },
    ];

    for (const img of pageImages) {
      const m = img.dataUrl?.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (m) {
        parts.push({
          text: `--- HÌNH ẢNH TRANG ${img.page} (${img.kind} - ${img.title}) ---`,
        });
        parts.push({
          inlineData: {
            mimeType: m[1],
            data: m[2],
          },
        });
      }
    }

    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ role: 'user', parts }],
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummaryVi: { type: Type.STRING },
            topSiteTrapsVi: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            pidRedlineFindings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  page: { type: Type.INTEGER },
                  pidNo: { type: Type.STRING },
                  findingsVi: { type: Type.ARRAY, items: { type: Type.STRING } },
                  boundaryNotes: { type: Type.STRING },
                },
                required: ['page', 'pidNo', 'findingsVi', 'boundaryNotes'],
              },
            },
            isoSpecialFindings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  page: { type: Type.INTEGER },
                  isoDrawing: { type: Type.STRING },
                  findingsVi: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['page', 'isoDrawing', 'findingsVi'],
              },
            },
            juniorWalkthroughTipsVi: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'executiveSummaryVi',
            'topSiteTrapsVi',
            'pidRedlineFindings',
            'isoSpecialFindings',
            'juniorWalkthroughTipsVi',
          ],
        },
      },
    });

    const rawText = response.text || '{}';
    const parsed = JSON.parse(rawText);

    return NextResponse.json({
      analyzedAt: new Date().toISOString(),
      model: modelName,
      ...parsed,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Lỗi gọi Gemini AI API';
    return NextResponse.json({ error: 'AI_ERROR', message }, { status: 500 });
  }
}
