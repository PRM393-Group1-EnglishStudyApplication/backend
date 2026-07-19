import { readFileSync } from 'node:fs';
import { cert, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

// Channel Android cho nhac hoc. App Flutter phai tao channel cung id nay,
// neu khong Android se dung channel mac dinh (importance thap hon).
export const STUDY_REMINDER_CHANNEL = 'study_reminders';

export interface PushMessage {
  token: string;
  title: string;
  body: string;
  // FCM chi chap nhan data dang string -> caller tu ep kieu truoc khi goi.
  data?: Record<string, string>;
  androidChannelId?: string;
}

export interface PushResult {
  provider: 'fcm' | 'log';
  success: boolean;
  // Token da chet (app go, token het han). Caller nen xoa khoi DB (FR-11).
  tokenInvalid?: boolean;
  detail?: unknown;
}

// FCM tra ve cac ma nay khi token khong con dung duoc nua.
const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

// undefined = chua thu khoi tao, null = khong co credential (che do log)
let messaging: Messaging | null | undefined;

function readServiceAccountJson(): string {
  const inline = env.firebase.serviceAccount.trim();
  if (inline) {
    return inline;
  }
  if (env.firebase.serviceAccountPath) {
    return readFileSync(env.firebase.serviceAccountPath, 'utf8');
  }
  return '';
}

function loadCredential(): ServiceAccount | null {
  const raw = readServiceAccountJson();
  if (!raw) {
    return null;
  }
  const parsed = JSON.parse(raw) as Record<string, string>;
  // Khi nhet JSON vao bien moi truong, xuong dong trong private_key thuong bi
  // escape thanh '\n' hai ky tu -> phai tra lai xuong dong that, khong thi PEM hong.
  if (typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }
  return {
    projectId: parsed.project_id,
    clientEmail: parsed.client_email,
    privateKey: parsed.private_key,
  };
}

function getFcm(): Messaging | null {
  if (messaging !== undefined) {
    return messaging;
  }

  try {
    const credential = loadCredential();
    if (!credential) {
      logger.warn('[notifications] Chua cau hinh FIREBASE_SERVICE_ACCOUNT -> chay che do log.');
      messaging = null;
      return messaging;
    }
    const [existing] = getApps();
    const app = existing ?? initializeApp({ credential: cert(credential) });
    messaging = getMessaging(app);
    logger.info(`[notifications] FCM san sang (project ${credential.projectId}).`);
  } catch (error) {
    // Credential hong khong duoc lam sap server -> degrade ve che do log (NFR-3).
    logger.error(`[notifications] Khoi tao firebase-admin that bai: ${(error as Error).message}`);
    messaging = null;
  }

  return messaging;
}

// Gui push notification qua FCM HTTP v1. Khong co credential -> che do "log".
export async function sendPush(message: PushMessage): Promise<PushResult> {
  const client = getFcm();
  if (!client) {
    logger.info(`[notifications:log] -> ${message.token}: ${message.title} - ${message.body}`);
    return { provider: 'log', success: true };
  }

  try {
    const messageId = await client.send({
      token: message.token,
      notification: { title: message.title, body: message.body },
      data: message.data ?? {},
      android: {
        priority: 'high',
        notification: {
          channelId: message.androidChannelId ?? STUDY_REMINDER_CHANNEL,
          sound: 'default',
        },
      },
      apns: {
        payload: { aps: { sound: 'default' } },
      },
    });
    return { provider: 'fcm', success: true, detail: messageId };
  } catch (error) {
    const code = (error as { code?: string }).code ?? '';
    const tokenInvalid = INVALID_TOKEN_CODES.has(code);
    if (!tokenInvalid) {
      logger.error(`[notifications:fcm] gui that bai (${code}): ${(error as Error).message}`);
    }
    return { provider: 'fcm', success: false, tokenInvalid, detail: code || (error as Error).message };
  }
}

// Chi dung trong test: xoa cache de lan goi sau doc lai cau hinh.
export function resetPushProvider(): void {
  messaging = undefined;
}
