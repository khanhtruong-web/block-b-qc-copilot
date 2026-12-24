import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { formatInch, rubberTorqueTable } from '@/data/bolting';

export const maxDuration = 45;

const KUKIL = rubberTorqueTable()
  .map((r) => `${formatInch(r.size)} ${r.soft150}/${r.soft300}`)
  .join('; ');

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const headerKey = req.headers.get('x-gemini-api-key')?.trim();
    const apiKey = headerKey;

    if (!apiKey) {
      return NextResponse.json(
        {
          error: 'MISSING_API_KEY',
          message: 'Chưa cấu hình Gemini API Key. Vui lòng nhập Key trong tab Cài đặt.',
        },
        { status: 401 }
      );
    }

    const question = (body.question as string)?.trim();
    if (!question) {
      return NextResponse.json({ error: 'EMPTY_QUESTION', message: 'Câu hỏi trống.' }, { status: 400 });
    }

    const modelName = (body.model as string) || 'gemini-2.5-flash';
    const packContext = body.packContext || {};

    const ai = new GoogleGenAI({ apiKey });

    const systemInstruction = `Bạn là Senior QC Piping Inspector 15 năm kinh nghiệm đóng mới giàn CPP Topside (Dự án Lô B - PQPOC / McDermott-PTSC).
Trả lời bằng Tiếng Việt rõ ràng, súc tích, thực chiến ngoài bãi cho Junior QC Inspector đang cầm điện thoại đi kiểm tra ngoài hiện trường.
Luôn trích dẫn cụ thể số trang PDF, số ISO, số Tag, mã Checksheet (P02-A / P05-A) hoặc Spec dự án (50006-00, 50009-00, 50010-00, 00003-00, WI A12) nếu có trong dữ liệu ngữ cảnh.
Các thông số cứng tuyệt đối không được sai:
- Lực siết flange GRE FF–FF, gasket Full Face (50006-00 p.26): 1"-1.5": Rec 30/Max 40 Nm; 2"-4": Rec 60/Max 75 Nm; 6"-8": Rec 80/Max 100 Nm; 10"-14": Rec 150/Max 180 Nm; 16": Rec 250/Max 300 Nm; 18"-20": Rec 400/Max 480 Nm; 22"-40": Rec 500/Max 600 Nm. Bắt buộc flat washer SS316, siết khô nếu bolt phủ PTFE (<=230°C).
- Mối GRE FF–RF, gasket cao su Flat Ring 60 Shore A: theo bảng hãng gasket KUKIL INNTOT (dự án siết không bôi trơn, giữ nguyên số trong bảng), Nm cho 150#/300#: ${KUKIL}. KHÔNG dùng bảng GRE FF–FF cho mối này. Flange GRE ghép với flange Cu-Ni: theo lực của GRE.
- Chọn thiết bị (50010-00 Table 1): 150# cờ-lê lực hoặc súng khí nén; bolt từ 1" ở line critical dùng hydraulic tensioner, chật chỗ thì được thay bằng torque wrench. Xì flange khi thử áp phải xả áp về 0 mới siết lại.
- GRE A12: Fitting FP-PP-G -> PSX-111 (3oz, WFT >= 7mm); Fitting FP-PP-B -> RP-10 (6oz, WFT >= 2mm). Dán băng keo cách 30mm, mài 40-60 grit, trộn >=60s. Không bọc Flange Cover ở P02-A; BẮT BUỘC bọc Flange Cover Pitt-Char XP (cure 5-6h) ở P05-A.
- Support GRE: Rubber lined, A01, A03, G02, FA phải HÀN đế 6 mm kín chu vi; R03, G07, FG, FGR, FR KHÔNG hàn đế; A02, G05 bắt bolt; weep hole bịt bằng Mastic (không seal weld); vát cạnh 2mm.

Ngữ cảnh gói Test Pack hiện tại:
${JSON.stringify(packContext).slice(0, 24000)}`;

    const response = await ai.models.generateContent({
      model: modelName,
      contents: [{ role: 'user', parts: [{ text: question }] }],
      config: {
        systemInstruction,
        temperature: 0.25,
      },
    });

    return NextResponse.json({
      answer: response.text || 'Không có phản hồi từ AI.',
      model: modelName,
      answeredAt: new Date().toISOString(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Lỗi gọi Gemini Chat API';
    return NextResponse.json({ error: 'AI_ERROR', message }, { status: 500 });
  }
}
