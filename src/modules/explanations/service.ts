import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { ApiError } from '../../utils/ApiError.js';
import { normalizeAnswer, toObjectId } from '../../utils/mongo.js';
import { isAnswerCorrect } from '../lessons/scoring.js';
import { ExerciseModel, ExerciseOptionModel } from '../exercises/model.js';
import { ExerciseExplanationModel, type IExplanationContent } from './model.js';
import { explanationRateLimiter } from './rateLimiter.js';
import { parseExplanationResponse } from './parse.js';

interface KimiChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
}

export interface ExplainResult {
  exercise_id: string;
  user_answer: string;
  correct_answer: string;
  explanation: IExplanationContent;
  cached: boolean;
}

// Tai dung giong dieu gia su tieng Anh cua chatbot (chat/service.ts) nhung ep tra ve JSON dung schema.
function buildSystemPrompt(level: string): string {
  return `Bạn là gia sư tiếng Anh cho người Việt trình độ ${level}. Trả lời NGẮN GỌN, thân thiện, bằng tiếng Việt, không quá 150 từ. Chỉ trả về JSON hợp lệ theo schema, không kèm text nào khác: {"why_wrong": "...", "why_correct": "...", "tip": "..."}`;
}

function buildUserPrompt(params: {
  exerciseType: string;
  question: string;
  options: string[];
  correctAnswer: string;
  userAnswer: string;
}): string {
  const { exerciseType, question, options, correctAnswer, userAnswer } = params;
  const lines = [`Câu hỏi (${exerciseType}): "${question}"`];

  if (exerciseType === 'multiple_choice' && options.length) {
    lines.push(`Các lựa chọn: ${options.join(', ')}`);
  }
  if (exerciseType === 'listening') {
    lines.push('Ghi chú: câu này người học nghe audio rồi gõ lại, lỗi có thể do nghe nhầm hoặc chính tả.');
  }

  lines.push(`Đáp án đúng: "${correctAnswer}"`);
  lines.push(`Học viên trả lời SAI: "${userAnswer}"`);
  lines.push('Hãy giải thích lỗi sai của học viên, vì sao đáp án đúng là đúng, và 1 mẹo ghi nhớ.');
  return lines.join('\n');
}

// Flow: load exercise + options -> check dap an van dung (FR-3) -> tra cache -> miss thi kiem tra
// cau hinh/rate limit -> goi Kimi -> parse JSON (fallback) -> ghi cache -> tra ket qua.
export async function explainWrongAnswer(
  exerciseId: string,
  userAnswer: string,
  userId: string
): Promise<ExplainResult> {
  const exerciseObjectId = toObjectId(exerciseId, 'exerciseId');
  const exercise = await ExerciseModel.findById(exerciseObjectId).lean();
  if (!exercise) {
    throw ApiError.notFound('Exercise khong ton tai.');
  }

  const options = await ExerciseOptionModel.find({ exercise_id: exerciseObjectId })
    .sort({ order_index: 1, _id: 1 })
    .lean();

  const acceptedAnswers = [exercise.correct_answer, ...options.filter((o) => o.is_correct).map((o) => o.option_text)];

  if (isAnswerCorrect(userAnswer, acceptedAnswers)) {
    throw ApiError.badRequest('Đáp án này đúng, không cần giải thích lỗi sai.');
  }

  const normalizedAnswer = normalizeAnswer(userAnswer);

  const cached = await ExerciseExplanationModel.findOne({
    exercise_id: exerciseObjectId,
    user_answer_normalized: normalizedAnswer,
  }).lean();

  if (cached) {
    return {
      exercise_id: exerciseId,
      user_answer: userAnswer,
      correct_answer: exercise.correct_answer,
      explanation: cached.explanation,
      cached: true,
    };
  }

  if (!env.kimi.apiKey) {
    throw new ApiError(503, 'Tính năng giải thích tạm không khả dụng.');
  }

  if (!explanationRateLimiter.consume(userId)) {
    throw new ApiError(429, 'Bạn đã dùng hết lượt giải thích AI trong giờ này. Vui lòng thử lại sau.');
  }

  const level = exercise.level || 'medium';
  const userPrompt = buildUserPrompt({
    exerciseType: exercise.exercise_type,
    question: exercise.question,
    options: options.map((o) => o.option_text),
    correctAnswer: exercise.correct_answer,
    userAnswer,
  });

  // Khong forward raw upstream body/loi mang ve client (co the chua thong tin noi bo cua Kimi) -
  // chi log server-side, tra ve message tieng Viet chung chung (502).
  let raw: string | undefined;
  try {
    const response = await fetch(`${env.kimi.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.kimi.apiKey}`,
      },
      body: JSON.stringify({
        model: env.kimi.model,
        messages: [
          { role: 'system', content: buildSystemPrompt(level) },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.3,
        max_tokens: env.kimi.maxTokens,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      logger.warn(`Kimi upstream error HTTP ${response.status}: ${detail}`);
      throw new ApiError(502, `Dịch vụ AI lỗi (HTTP ${response.status}).`);
    }

    const data = (await response.json()) as KimiChatResponse;
    raw = data.choices?.[0]?.message?.content?.trim();
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    // Loi mang (fetch throw) hoac body khong phai JSON hop le -> khong lo message goc ra ngoai
    logger.error(`Kimi request failed: ${err instanceof Error ? err.message : String(err)}`);
    throw new ApiError(502, 'Dịch vụ AI không khả dụng.');
  }

  if (!raw) {
    throw new ApiError(502, 'Dịch vụ AI không trả về nội dung.');
  }

  const explanation = parseExplanationResponse(raw);

  try {
    await ExerciseExplanationModel.create({
      exercise_id: exerciseObjectId,
      user_answer_normalized: normalizedAnswer,
      explanation,
      model: env.kimi.model,
    });
  } catch (err) {
    // 2 request dua nhau cung mot khoa -> unique index chan ban ghi thu 2, nuot loi duplicate (FR-6/edge case)
    if (!isDuplicateKeyError(err)) {
      throw err;
    }
  }

  return {
    exercise_id: exerciseId,
    user_answer: userAnswer,
    correct_answer: exercise.correct_answer,
    explanation,
    cached: false,
  };
}

// Goi khi exercise/option bi sua/xoa (FR-6) - xoa cache giai thich cu cua exercise do
export async function clearExplanationCache(exerciseId: string): Promise<void> {
  await ExerciseExplanationModel.deleteMany({ exercise_id: toObjectId(exerciseId, 'exerciseId') });
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000;
}
