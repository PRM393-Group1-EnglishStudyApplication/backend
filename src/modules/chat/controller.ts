import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { sendSuccess } from '../../utils/ApiResponse.js';
import { askTutor, type ChatTurn } from './service.js';

export const chatSchema = z.object({
  message: z.string().min(1, 'message khong duoc de trong').max(2000),
  // Lich su hoi thoai do frontend (Flutter) tu giu va gui len de chat nhieu luot.
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().min(1).max(4000),
      })
    )
    .max(20)
    .optional(),
});

type ChatBody = z.infer<typeof chatSchema>;

// POST /api/chat - hoi chatbot AI ve tu vung / ngu phap / phat am
export const chat = asyncHandler(async (req, res) => {
  const { message, history } = req.body as ChatBody;
  const reply = await askTutor(message, (history as ChatTurn[]) || []);
  return sendSuccess(res, { reply }, 'Chatbot reply');
});
