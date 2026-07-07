import { Router } from 'express';
import { validate } from '../../middlewares/validate.middleware.js';
import { chat, chatSchema } from './controller.js';

export const chatRouter = Router();

// Public: Flutter goi de hoi chatbot AI (tu vung / ngu phap / phat am).
// Muon bat buoc dang nhap thi them requireAuth: chatRouter.post('/', requireAuth, validate(...), chat)
chatRouter.post('/', validate(chatSchema), chat);
