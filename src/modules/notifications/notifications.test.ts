import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { UserModel, type UserDocument } from '../auth/model.js';
import { PracticeAttemptModel } from '../practice/model.js';
import { UserExerciseAnswerModel, UserProgressModel } from '../progress/model.js';
import { DeviceTokenModel, NotificationLogModel, ReminderSettingModel } from './model.js';
import {
  NOTIFICATION_TYPE_STREAK,
  dispatchDueReminders,
  hasStudiedToday,
  registerDeviceToken,
  sendNotificationToUser,
  updateReminderSetting,
} from './service.js';

let memoryServer: MongoMemoryServer;

before(async () => {
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
});

after(async () => {
  await mongoose.disconnect();
  await memoryServer.stop();
});

beforeEach(async () => {
  await Promise.all([
    UserModel.deleteMany({}),
    DeviceTokenModel.deleteMany({}),
    ReminderSettingModel.deleteMany({}),
    NotificationLogModel.deleteMany({}),
    UserProgressModel.deleteMany({}),
    UserExerciseAnswerModel.deleteMany({}),
    PracticeAttemptModel.deleteMany({}),
  ]);
});

const VN = 420; // UTC+7
const PDT = -420; // UTC-7

// 2026-06-13 la Thu Bay (getUTCDay() === 6), giong file reminder.test.ts
const utc = (h: number, m: number, day = 13) => new Date(Date.UTC(2026, 5, day, h, m, 0));

async function createUser(streakCount = 0, fullName = 'Nguyen Van Huy'): Promise<UserDocument> {
  return UserModel.create({
    email: `${new Types.ObjectId().toString()}@example.com`,
    full_name: fullName,
    role: 'student',
    total_xp: 0,
    current_level: 'beginner',
    streak_count: streakCount,
  });
}

// Tao san cau hinh nhac + 1 thiet bi de co cho ma gui.
async function seedReminder(
  userId: Types.ObjectId,
  overrides: Record<string, unknown> = {}
) {
  await DeviceTokenModel.create({
    user_id: userId,
    token: `tok-${new Types.ObjectId().toString()}`,
    platform: 'android',
  });
  return ReminderSettingModel.create({
    user_id: userId,
    enabled: true,
    time: '19:00',
    days: [],
    tz_offset_minutes: 0,
    last_sent_at: null,
    ...overrides,
  });
}

describe('notifications.dispatchDueReminders', () => {
  it('gui nhac cho user den gio va ghi NotificationLog type streak_reminder', async () => {
    const user = await createUser(4);
    await seedReminder(user._id);

    const result = await dispatchDueReminders(utc(19, 0));
    assert.deepEqual(result, { dispatched: 1, skipped: 0 });

    const logs = await NotificationLogModel.find({ user_id: user._id }).lean();
    assert.equal(logs.length, 1);
    assert.equal(logs[0].type, NOTIFICATION_TYPE_STREAK);
    assert.equal(logs[0].provider, 'log'); // khong cau hinh FCM -> che do log
    assert.equal(logs[0].success, true);

    // last_sent_at duoc danh dau de khong gui lai trong ngay
    const setting = await ReminderSettingModel.findOne({ user_id: user._id }).lean();
    assert.ok(setting?.last_sent_at);
  });

  it('khong gui khi reminder bi tat', async () => {
    const user = await createUser(4);
    await seedReminder(user._id, { enabled: false });

    const result = await dispatchDueReminders(utc(19, 0));
    assert.deepEqual(result, { dispatched: 0, skipped: 0 });
    assert.equal(await NotificationLogModel.countDocuments({}), 0);
  });

  it('khong gui trung khi chay 2 lan trong cua so 5 phut', async () => {
    const user = await createUser(4);
    await seedReminder(user._id);

    const first = await dispatchDueReminders(utc(19, 0));
    assert.equal(first.dispatched, 1);

    const second = await dispatchDueReminders(utc(19, 2));
    assert.deepEqual(second, { dispatched: 0, skipped: 0 });
    assert.equal(await NotificationLogModel.countDocuments({ user_id: user._id }), 1);
  });

  // User chua co thiet bi thi khong duoc dot luot nhac cua ca ngay: ho co the vua mo
  // app va dang ky token ngay trong cua so 5 phut.
  it('user chua co device token -> khong tinh dispatched, dang ky ngay sau van nhan duoc', async () => {
    const user = await createUser(4);
    await ReminderSettingModel.create({
      user_id: user._id,
      enabled: true,
      time: '19:00',
      days: [],
      tz_offset_minutes: 0,
    });

    const result = await dispatchDueReminders(utc(19, 0));
    assert.deepEqual(result, { dispatched: 0, skipped: 0 });
    assert.equal(await NotificationLogModel.countDocuments({ user_id: user._id }), 0);

    await registerDeviceToken(user._id.toString(), 'tok-late', 'android');
    const retry = await dispatchDueReminders(utc(19, 1));
    assert.deepEqual(retry, { dispatched: 1, skipped: 0 });
    assert.equal(await NotificationLogModel.countDocuments({ user_id: user._id }), 1);
  });

  it('noi dung nhac phan anh streak_count cua User', async () => {
    const user = await createUser(12, 'Nguyen Van Huy');
    await seedReminder(user._id);

    await dispatchDueReminders(utc(19, 0));

    const log = await NotificationLogModel.findOne({ user_id: user._id }).lean();
    assert.ok(log);
    assert.match(log.title, /12/);
    assert.match(log.body, /Huy/);

    // Streak 0 -> loi keu goi bat dau, khong nhac so ngay
    const rookie = await createUser(0, 'Tran Thi Mai');
    await seedReminder(rookie._id);
    await dispatchDueReminders(utc(19, 3));
    const rookieLog = await NotificationLogModel.findOne({ user_id: rookie._id }).lean();
    assert.ok(rookieLog);
    assert.match(rookieLog.title, /Bắt đầu/);
    assert.match(rookieLog.body, /Mai/);
  });
});

describe('notifications.dispatchDueReminders FR-9 (da hoc hom nay)', () => {
  it('bo qua khi da hoan thanh lesson hom nay (UserProgress.completed_at)', async () => {
    const user = await createUser(4);
    await seedReminder(user._id);
    await UserProgressModel.create({
      user_id: user._id,
      lesson_id: new Types.ObjectId(),
      is_completed: true,
      score: 100,
      earned_xp: 10,
      completed_at: utc(8, 0),
    });

    const result = await dispatchDueReminders(utc(19, 0));
    assert.deepEqual(result, { dispatched: 0, skipped: 1 });
    assert.equal(await NotificationLogModel.countDocuments({}), 0);
  });

  it('bo qua khi da tra loi bai tap hom nay (UserExerciseAnswer.answered_at)', async () => {
    const user = await createUser(4);
    await seedReminder(user._id);
    await UserExerciseAnswerModel.create({
      user_id: user._id,
      exercise_id: new Types.ObjectId(),
      user_answer: 'hello',
      is_correct: true,
      answered_at: utc(8, 0),
    });

    const result = await dispatchDueReminders(utc(19, 0));
    assert.deepEqual(result, { dispatched: 0, skipped: 1 });
    assert.equal(await NotificationLogModel.countDocuments({}), 0);
  });

  it('bo qua khi da lam practice hom nay (PracticeAttempt.created_at)', async () => {
    const user = await createUser(4);
    await seedReminder(user._id);
    await PracticeAttemptModel.create({
      user_id: user._id,
      total_questions: 10,
      correct_answers: 8,
      score: 80,
      earned_xp: 10,
      created_at: utc(8, 0),
    });

    const result = await dispatchDueReminders(utc(19, 0));
    assert.deepEqual(result, { dispatched: 0, skipped: 1 });
    assert.equal(await NotificationLogModel.countDocuments({}), 0);
  });

  it('van gui khi hoat dong hoc thuoc ngay hom qua (ngoai khoang ngay dia phuong)', async () => {
    const user = await createUser(4);
    await seedReminder(user._id);
    await PracticeAttemptModel.create({
      user_id: user._id,
      total_questions: 10,
      correct_answers: 8,
      score: 80,
      earned_xp: 10,
      created_at: utc(20, 0, 12), // hom qua theo UTC
    });

    const result = await dispatchDueReminders(utc(19, 0));
    assert.deepEqual(result, { dispatched: 1, skipped: 0 });
  });
});

describe('notifications hasStudiedToday theo mui gio cua user', () => {
  it('bo qua user da hoc trong ngay DIA PHUONG du hoat dong roi vao ngay UTC khac', async () => {
    // tz = UTC+7. Luc 12:00Z ngay 13 = 19:00 gio VN ngay 13.
    // Ngay 13 theo lich VN = [12T17:00Z, 13T17:00Z).
    // Hoat dong luc 12T18:00Z = 01:00 sang 13/6 gio VN -> DA hoc hom nay theo lich VN,
    // nhung KHONG thuoc ngay 13 theo UTC. Kiem tra theo lich dia phuong phai thang.
    const user = await createUser(4);
    await seedReminder(user._id, { tz_offset_minutes: VN, time: '19:00' });
    const studiedAt = utc(18, 0, 12);
    await PracticeAttemptModel.create({
      user_id: user._id,
      total_questions: 10,
      correct_answers: 8,
      score: 80,
      earned_xp: 10,
      created_at: studiedAt,
    });

    const now = utc(12, 0); // 19:00 gio VN
    // Chung minh hai cach tinh mau thuan nhau
    assert.equal(await hasStudiedToday(user._id.toString(), now, VN), true);
    assert.equal(await hasStudiedToday(user._id.toString(), now, 0), false);

    const result = await dispatchDueReminders(now);
    assert.deepEqual(result, { dispatched: 0, skipped: 1 });
  });

  it('van gui khi hoat dong thuoc ngay UTC hom nay nhung ngay dia phuong hom qua', async () => {
    // tz = UTC-7. Luc 12:00Z ngay 13 = 05:00 sang ngay 13 gio dia phuong.
    // Ngay 13 dia phuong = [13T07:00Z, 14T07:00Z). Hoat dong luc 13T03:00Z = 20:00
    // ngay 12 gio dia phuong -> chua hoc "hom nay" -> phai gui nhac.
    const user = await createUser(4);
    await seedReminder(user._id, { tz_offset_minutes: PDT, time: '05:00' });
    await PracticeAttemptModel.create({
      user_id: user._id,
      total_questions: 10,
      correct_answers: 8,
      score: 80,
      earned_xp: 10,
      created_at: utc(3, 0),
    });

    const now = utc(12, 0);
    assert.equal(await hasStudiedToday(user._id.toString(), now, PDT), false);
    assert.equal(await hasStudiedToday(user._id.toString(), now, 0), true);

    const result = await dispatchDueReminders(now);
    assert.deepEqual(result, { dispatched: 1, skipped: 0 });
  });
});

describe('notifications.sendNotificationToUser', () => {
  it('gui toi tat ca thiet bi cua user, hop thu chi mot ban ghi', async () => {
    const user = await createUser(2);
    const other = await createUser(2);
    await registerDeviceToken(user._id.toString(), 'tok-a', 'android');
    await registerDeviceToken(user._id.toString(), 'tok-b', 'ios');
    await registerDeviceToken(user._id.toString(), 'tok-c', 'web');
    await registerDeviceToken(other._id.toString(), 'tok-other', 'android');

    const result = await sendNotificationToUser(user._id.toString(), 'Tieu de', 'Noi dung', {
      type: NOTIFICATION_TYPE_STREAK,
    });

    assert.equal(result.sent, 3);
    assert.equal(result.failed, 0);
    assert.equal(result.removedTokens, 0);
    assert.deepEqual(
      result.results.map((item) => item.token).sort(),
      ['tok-a', 'tok-b', 'tok-c']
    );

    const logs = await NotificationLogModel.find({ user_id: user._id }).lean();
    assert.equal(logs.length, 1);
    assert.equal(logs[0].type, NOTIFICATION_TYPE_STREAK);
    // Khong duoc dinh sang user khac
    assert.equal(await NotificationLogModel.countDocuments({ user_id: other._id }), 0);
  });

  it('user nhieu thiet bi -> gui het may nhung hop thu chi mot ban ghi', async () => {
    const user = await createUser(3);
    await registerDeviceToken(user._id.toString(), 'tok-phone', 'android');
    await registerDeviceToken(user._id.toString(), 'tok-tablet', 'android');

    const result = await sendNotificationToUser(user._id.toString(), 'Tieu de', 'Noi dung');
    assert.equal(result.sent, 2);
    assert.equal(result.results.length, 2);

    const logs = await NotificationLogModel.find({ user_id: user._id }).lean();
    assert.equal(logs.length, 1);
    assert.equal(logs[0].type, 'general'); // mac dinh khi khong truyen options.type
  });

  it('user khong co thiet bi nao -> khong gui gi, khong ghi log', async () => {
    const user = await createUser(3);
    const result = await sendNotificationToUser(user._id.toString(), 'Tieu de', 'Noi dung');
    assert.deepEqual(result, { sent: 0, failed: 0, removedTokens: 0, results: [] });
    assert.equal(await NotificationLogModel.countDocuments({ user_id: user._id }), 0);
  });

  it('registerDeviceToken upsert theo token, khong tao ban ghi trung', async () => {
    const user = await createUser();
    await registerDeviceToken(user._id.toString(), 'tok-dup', 'android');
    await registerDeviceToken(user._id.toString(), 'tok-dup', 'ios');

    const tokens = await DeviceTokenModel.find({ user_id: user._id }).lean();
    assert.equal(tokens.length, 1);
    assert.equal(tokens[0].platform, 'ios');
  });
});

describe('notifications.updateReminderSetting', () => {
  it('xoa last_sent_at de doi gio trong ngay van nhac lai duoc', async () => {
    const user = await createUser(4);
    await seedReminder(user._id);

    await dispatchDueReminders(utc(19, 0));
    assert.equal(await NotificationLogModel.countDocuments({ user_id: user._id }), 1);

    const updated = await updateReminderSetting(user._id.toString(), { time: '20:00' });
    assert.equal(updated?.time, '20:00');
    assert.equal(updated?.last_sent_at, null);

    // Gio moi trong cung ngay -> phai gui lai
    const result = await dispatchDueReminders(utc(20, 0));
    assert.deepEqual(result, { dispatched: 1, skipped: 0 });
    assert.equal(await NotificationLogModel.countDocuments({ user_id: user._id }), 2);
  });

  // BUG (dang cho xac nhan): updateReminderSetting xoa last_sent_at cho MOI lan cap nhat,
  // ke ca khi payload khong doi gio. App Flutter dong bo cai dat luc mo app / khi user
  // bat-tat cong tac -> reminder duoc "nap dan" lai va ban them mot lan nua ngay trong
  // cua so 5 phut. Ky vong: 1 nhac / 1 ngay dia phuong (NFR-1).
  // service.ts:54 -> nen chi xoa last_sent_at khi time/days/tz thuc su thay doi.
  it('PUT cai dat khong doi gi -> khong gui nhac lan 2 trong cung cua so', async () => {
    const user = await createUser(4);
    await seedReminder(user._id);

    await dispatchDueReminders(utc(19, 0));
    assert.equal(await NotificationLogModel.countDocuments({ user_id: user._id }), 1);

    // Dong bo lai dung gio cu, khong thay doi gi
    await updateReminderSetting(user._id.toString(), { time: '19:00' });

    const again = await dispatchDueReminders(utc(19, 2));
    assert.deepEqual(again, { dispatched: 0, skipped: 0 });
    assert.equal(await NotificationLogModel.countDocuments({ user_id: user._id }), 1);
  });

  it('tao moi cau hinh khi user chua co (upsert)', async () => {
    const user = await createUser();
    const created = await updateReminderSetting(user._id.toString(), {
      time: '07:30',
      tz_offset_minutes: VN,
    });
    assert.equal(created?.time, '07:30');
    assert.equal(created?.tz_offset_minutes, VN);
    assert.equal(created?.enabled, true);
  });
});
