import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';

export type ChatRole = 'user' | 'assistant';

export interface ChatTurn {
  role: ChatRole;
  text: string;
}

// System prompt: gia su tieng Anh cho nguoi Viet (tra loi tu vung / ngu phap / phat am)
export const SYSTEM_PROMPT = `Bạn là trợ lý AI dạy tiếng Anh thân thiện trong ứng dụng học tiếng Anh (kiểu Duolingo) dành cho người Việt.

Nhiệm vụ của bạn là giúp học viên về:
- Từ vựng: nghĩa, cách dùng, từ đồng nghĩa/trái nghĩa, ví dụ câu.
- Ngữ pháp: giải thích quy tắc ngắn gọn, dễ hiểu, kèm ví dụ.
- Phát âm: mô tả cách phát âm bằng phiên âm IPA và gợi ý mẹo đọc.

Nguyên tắc trả lời:
- Chỉ dùng tiếng Việt và tiếng Anh; TUYỆT ĐỐI không dùng tiếng Trung hay bất kỳ ngôn ngữ nào khác (ví dụ: viết "tính từ (adjective)", không viết chữ Hán).
- Trả lời bằng tiếng Việt (trừ khi người dùng yêu cầu tiếng Anh), nhưng luôn kèm ví dụ tiếng Anh.
- Ngắn gọn, rõ ràng, đúng trọng tâm; ưu tiên gạch đầu dòng khi liệt kê.
- Với từ vựng, hãy nêu: nghĩa, loại từ, phiên âm IPA, và 1-2 câu ví dụ.
- Nếu câu hỏi không liên quan đến học tiếng Anh, hãy lịch sự hướng người dùng quay lại chủ đề học tiếng Anh.`;

interface ChatMessage {
  role: 'system' | ChatRole;
  content: string;
}

interface KimiResponse {
  choices?: Array<{
    message?: { role?: string; content?: string };
    finish_reason?: string;
  }>;
  error?: { message?: string };
}

// Ghep system prompt + lich su hoi thoai (frontend gui len) + tin nhan moi thanh mang messages (chuan OpenAI).
// Ham thuan -> unit test duoc.
export function buildMessages(message: string, history: ChatTurn[] = []): ChatMessage[] {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history.map((turn) => ({ role: turn.role, content: turn.text })),
    { role: 'user' as const, content: message },
  ];
}

// Goi Kimi (Moonshot AI, API tuong thich OpenAI) va tra ve cau tra loi cua chatbot.
export async function askTutor(message: string, history: ChatTurn[] = []): Promise<string> {
  const cleaned = message.trim();
  if (!cleaned) {
    throw ApiError.badRequest('message khong duoc de trong.');
  }
  if (!env.kimi.apiKey) {
    throw new ApiError(503, 'Chatbot chua duoc cau hinh (thieu KIMI_API_KEY).');
  }

  const response = await fetch(`${env.kimi.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.kimi.apiKey}`,
    },
    body: JSON.stringify({
      model: env.kimi.model,
      messages: buildMessages(cleaned, history),
      temperature: 0.6,
      max_tokens: env.kimi.maxTokens,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new ApiError(502, `Dich vu AI loi (HTTP ${response.status}).`, detail || undefined);
  }

  const data = (await response.json()) as KimiResponse;
  const reply = data.choices?.[0]?.message?.content?.trim();

  if (!reply) {
    throw new ApiError(502, 'Dich vu AI khong tra ve noi dung.');
  }

  return reply;
}
