// Logic lich nhac hoc thuan (khong phu thuoc DB) -> de unit test (WBS 7.0)

// Scheduler quet moi 60s nhung co the tre (server restart, event loop lag). Neu khop
// dung tung phut thi mot tick tre la mat luon nhac hom do. Thay vao do cho phep gui bu
// trong vai phut dau, con chong trung bang last_sent_at (NFR-1: den trong +-5 phut).
export const REMINDER_WINDOW_MINUTES = 5;

// Bien do mui gio hop le tren the gioi: UTC-12 .. UTC+14
export const MIN_TZ_OFFSET_MINUTES = -720;
export const MAX_TZ_OFFSET_MINUTES = 840;

export function isValidTimeString(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

export function isValidTzOffset(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_TZ_OFFSET_MINUTES && value <= MAX_TZ_OFFSET_MINUTES;
}

// Gia tri thieu/hong -> 0 (tuc UTC), giu nguyen hanh vi cu cho cac ban ghi tao truoc
// khi co field nay, va cho client cu khong gui tz_offset_minutes.
export function normalizeTzOffset(value?: number | null): number {
  return typeof value === 'number' && isValidTzOffset(value) ? value : 0;
}

// Doi thoi diem UTC sang "gio dia phuong" cua user bang cach cong offset vao,
// roi doc bang cac ham getUTC* -> ket qua khong phu thuoc timezone cua may chay server.
export function toLocalTime(now: Date, tzOffsetMinutes?: number | null): Date {
  return new Date(now.getTime() + normalizeTzOffset(tzOffsetMinutes) * 60_000);
}

// 'HH:mm' -> so phut tu nua dem. Tra -1 neu chuoi khong hop le.
export function parseTimeToMinutes(time: string): number {
  if (!isValidTimeString(time)) {
    return -1;
  }
  const [hh, mm] = time.split(':');
  return Number(hh) * 60 + Number(mm);
}

// Khoa ngay theo lich dia phuong cua user, dung de so "da gui hom nay chua".
export function localDayKey(date: Date, tzOffsetMinutes?: number | null): string {
  const local = toLocalTime(date, tzOffsetMinutes);
  const month = String(local.getUTCMonth() + 1).padStart(2, '0');
  const day = String(local.getUTCDate()).padStart(2, '0');
  return `${local.getUTCFullYear()}-${month}-${day}`;
}

// Khoang [start, end) theo gio UTC bao tron mot ngay theo lich dia phuong cua user.
// Dung de hoi "hom nay user da hoc chua" (FR-9) dung theo ngay cua ho, khong phai ngay UTC.
export function localDayRangeUtc(
  now: Date,
  tzOffsetMinutes?: number | null
): { start: Date; end: Date } {
  const offsetMs = normalizeTzOffset(tzOffsetMinutes) * 60_000;
  const local = new Date(now.getTime() + offsetMs);
  const localMidnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const start = new Date(localMidnight - offsetMs);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60_000) };
}

export interface ReminderScheduleLike {
  enabled: boolean;
  time: string; // 'HH:mm' theo gio dia phuong cua user
  days: number[]; // 0=CN ... 6=Thu7. Rong = moi ngay
  tz_offset_minutes?: number | null; // so phut cong vao UTC de ra gio dia phuong (VN = 420)
  last_sent_at?: Date | null;
}

// Kiem tra co phai luc gui nhac khong: dung thu, dang trong cua so sau gio dat,
// va chua gui trong ngay dia phuong hom nay.
export function isReminderDue(setting: ReminderScheduleLike, now: Date): boolean {
  if (!setting.enabled) {
    return false;
  }
  const targetMinutes = parseTimeToMinutes(setting.time);
  if (targetMinutes < 0) {
    return false;
  }

  const local = toLocalTime(now, setting.tz_offset_minutes);
  if (setting.days.length > 0 && !setting.days.includes(local.getUTCDay())) {
    return false;
  }

  const currentMinutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  const elapsed = currentMinutes - targetMinutes;
  if (elapsed < 0 || elapsed >= REMINDER_WINDOW_MINUTES) {
    return false;
  }

  if (
    setting.last_sent_at &&
    localDayKey(setting.last_sent_at, setting.tz_offset_minutes) ===
      localDayKey(now, setting.tz_offset_minutes)
  ) {
    return false;
  }

  return true;
}

export interface ReminderMessage {
  title: string;
  body: string;
}

// Lay ten goi than mat (tu cuoi cung trong ho ten) de cham vao body.
function shortName(fullName?: string | null): string {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : '';
}

// FR-8: noi dung nhac doi theo streak_count. Chuoi cang dai thi loi nhac cang "co gia phai tra".
export function buildReminderMessage(
  streakCount: number,
  fullName?: string | null
): ReminderMessage {
  const streak = Number.isFinite(streakCount) && streakCount > 0 ? Math.floor(streakCount) : 0;
  const name = shortName(fullName);
  const vocative = name ? `, ${name} ơi` : '';

  if (streak >= 3) {
    return {
      title: `🔥 Chuỗi ${streak} ngày sắp mất!`,
      body: `Học 5 phút ngay để giữ lửa nào${vocative}.`,
    };
  }
  if (streak > 0) {
    return {
      title: `🔥 Bạn đang có chuỗi ${streak} ngày`,
      body: `Vào học 5 phút để không đứt chuỗi${vocative}.`,
    };
  }
  return {
    title: 'Bắt đầu chuỗi học mới hôm nay 💪',
    body: `Chỉ 5 phút thôi, vào học nào${vocative}.`,
  };
}
