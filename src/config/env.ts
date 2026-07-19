import dotenv from 'dotenv';

dotenv.config();

function required(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  isProd: process.env.NODE_ENV === 'production',

  databaseUrl: required('DATABASE_URL'),
  clerk: {
    publishableKey: required('CLERK_PUBLISHABLE_KEY'),
    secretKey: required('CLERK_SECRET_KEY'),
    webhookSigningSecret: required('CLERK_WEBHOOK_SIGNING_SECRET'),
    // Tuy chon: PEM public key (Clerk Dashboard > API Keys > JWT public key).
    // Khi co, verifyToken chay networkless -> handshake socket khong goi mang.
    jwtKey: process.env.CLERK_JWT_KEY || '',
  },

  corsOrigin: process.env.CORS_ORIGIN || '*',

  // Upload anh len AWS S3. Bat buoc khi dung endpoint /api/uploads/image.
  aws: {
    region: process.env.AWS_REGION || 'ap-southeast-1',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    s3Bucket: process.env.AWS_S3_BUCKET || '',
    // Tuy chon: CloudFront/CDN domain de tao public URL. Mac dinh dung S3 virtual-hosted URL.
    s3PublicBaseUrl: process.env.AWS_S3_PUBLIC_BASE_URL || '',
  },

  // 6.0 - TTS proxy. Mac dinh dung Google Translate TTS (khong can API key).
  tts: {
    baseUrl: process.env.TTS_BASE_URL || 'https://translate.google.com/translate_tts',
    defaultLang: process.env.TTS_DEFAULT_LANG || 'en',
    maxLength: Number(process.env.TTS_MAX_LENGTH) || 200,
  },

  // 6.2 - Chatbot AI (Kimi / Moonshot AI, tuong thich OpenAI). Lay key tai https://platform.moonshot.ai
  kimi: {
    apiKey: process.env.KIMI_API_KEY || '',
    model: process.env.KIMI_MODEL || 'moonshot-v1-8k',
    // Ban quoc te: https://api.moonshot.ai/v1 | Ban Trung Quoc: https://api.moonshot.cn/v1
    baseUrl: process.env.KIMI_BASE_URL || 'https://api.moonshot.ai/v1',
    maxTokens: Number(process.env.KIMI_MAX_TOKENS) || 1024,
  },

  // 6.1 - Push notification qua FCM HTTP v1 (firebase-admin).
  // Legacy API (FCM_SERVER_KEY + /fcm/send) da bi Google tat tu 07/2024 nen phai dung
  // service account. Lay tai Firebase Console > Project settings > Service accounts >
  // Generate new private key. Chon 1 trong 2 cach cau hinh:
  //   FIREBASE_SERVICE_ACCOUNT      = noi dung JSON (1 dong) - tien cho Render/Docker
  //   FIREBASE_SERVICE_ACCOUNT_PATH = duong dan toi file JSON - tien khi chay local
  // Khong cau hinh gi -> provider chay che do "log" (in ra console, khong gui that).
  firebase: {
    serviceAccount: process.env.FIREBASE_SERVICE_ACCOUNT || '',
    serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || '',
  },
  notifications: {
    schedulerEnabled: process.env.NOTIFICATIONS_SCHEDULER_ENABLED === 'true',
  },
} as const;
