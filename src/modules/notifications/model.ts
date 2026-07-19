import { Schema, model, type Types } from 'mongoose';

export const devicePlatforms = ['android', 'ios', 'web'] as const;
export type DevicePlatform = (typeof devicePlatforms)[number];

// Token thiet bi de gui push qua FCM
export interface IDeviceToken {
  user_id: Types.ObjectId;
  token: string;
  platform: DevicePlatform;
  created_at?: Date;
}

const deviceTokenSchema = new Schema<IDeviceToken>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    token: { type: String, required: true, unique: true },
    platform: { type: String, enum: devicePlatforms, default: 'android' },
    created_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false }
);

export const DeviceTokenModel = model<IDeviceToken>('DeviceToken', deviceTokenSchema, 'device_tokens');

// Cau hinh nhac hoc dinh ky cua tung user
export interface IReminderSetting {
  user_id: Types.ObjectId;
  enabled: boolean;
  time: string; // 'HH:mm' theo gio dia phuong cua user
  days: number[]; // 0=CN ... 6=Thu7. Rong = moi ngay
  // So phut cong vao UTC de ra gio dia phuong (VN = 420). App gui len khi luu cai dat.
  // Mac dinh 0 = UTC, giu nguyen hanh vi cu cho ban ghi tao truoc khi co field nay.
  tz_offset_minutes: number;
  // Lan gui gan nhat, dung de khong gui trung trong cung mot ngay dia phuong.
  last_sent_at?: Date | null;
  updated_at?: Date;
}

const reminderSettingSchema = new Schema<IReminderSetting>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    enabled: { type: Boolean, default: true },
    time: { type: String, default: '19:00' },
    days: { type: [Number], default: [] },
    tz_offset_minutes: { type: Number, default: 0 },
    last_sent_at: { type: Date, default: null },
    updated_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false }
);

export const ReminderSettingModel = model<IReminderSetting>(
  'ReminderSetting',
  reminderSettingSchema,
  'reminder_settings'
);

// Nhat ky thong bao da gui
export interface INotificationLog {
  user_id: Types.ObjectId;
  title: string;
  body: string;
  // Loai thong bao, trung voi data.type gui xuong app (streak_reminder, test...).
  // De mo cho v2 them loai moi (match_result, flashcards_due...).
  type: string;
  provider: string;
  success: boolean;
  created_at?: Date;
}

const notificationLogSchema = new Schema<INotificationLog>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    type: { type: String, default: 'general' },
    provider: { type: String, default: 'log' },
    success: { type: Boolean, default: false },
    created_at: { type: Date, default: () => new Date() },
  },
  { versionKey: false }
);

export const NotificationLogModel = model<INotificationLog>(
  'NotificationLog',
  notificationLogSchema,
  'notification_logs'
);
