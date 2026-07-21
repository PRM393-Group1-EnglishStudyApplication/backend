import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReminderMessage,
  isReminderDue,
  isValidTimeString,
  localDayKey,
  localDayRangeUtc,
  normalizeTzOffset,
  parseTimeToMinutes,
} from './reminder.js';

// 2026-06-13 la Thu Bay (getUTCDay() === 6)
const at = (h: number, m: number) => new Date(Date.UTC(2026, 5, 13, h, m, 0));

const VN = 420; // UTC+7

describe('reminder.isValidTimeString', () => {
  it('chap nhan HH:mm hop le', () => {
    assert.equal(isValidTimeString('00:00'), true);
    assert.equal(isValidTimeString('19:30'), true);
    assert.equal(isValidTimeString('23:59'), true);
  });

  it('tu choi gia tri sai', () => {
    assert.equal(isValidTimeString('24:00'), false);
    assert.equal(isValidTimeString('7:5'), false);
    assert.equal(isValidTimeString('19h30'), false);
  });
});

describe('reminder.parseTimeToMinutes', () => {
  it('doi HH:mm sang so phut', () => {
    assert.equal(parseTimeToMinutes('00:00'), 0);
    assert.equal(parseTimeToMinutes('19:30'), 19 * 60 + 30);
  });

  it('tra -1 khi khong hop le', () => {
    assert.equal(parseTimeToMinutes('bad'), -1);
  });
});

describe('reminder.normalizeTzOffset', () => {
  it('giu offset hop le', () => {
    assert.equal(normalizeTzOffset(VN), VN);
    assert.equal(normalizeTzOffset(-300), -300);
  });

  it('ve 0 khi thieu hoac ngoai bien', () => {
    assert.equal(normalizeTzOffset(undefined), 0);
    assert.equal(normalizeTzOffset(null), 0);
    assert.equal(normalizeTzOffset(9999), 0);
    assert.equal(normalizeTzOffset(30.5), 0);
  });
});

describe('reminder.isReminderDue', () => {
  it('dung gio, moi ngay -> due', () => {
    assert.equal(isReminderDue({ enabled: true, time: '19:00', days: [] }, at(19, 0)), true);
  });

  it('gui bu trong cua so 5 phut sau gio dat', () => {
    // Scheduler tre 1 tick van con gui duoc (NFR-1)
    assert.equal(isReminderDue({ enabled: true, time: '19:00', days: [] }, at(19, 4)), true);
    assert.equal(isReminderDue({ enabled: true, time: '19:00', days: [] }, at(19, 5)), false);
  });

  it('chua den gio -> khong due', () => {
    assert.equal(isReminderDue({ enabled: true, time: '19:00', days: [] }, at(18, 59)), false);
  });

  it('tat -> khong due', () => {
    assert.equal(isReminderDue({ enabled: false, time: '19:00', days: [] }, at(19, 0)), false);
  });

  it('chi gui dung thu trong tuan', () => {
    // 13/6/2026 = thu 7 (6)
    assert.equal(isReminderDue({ enabled: true, time: '19:00', days: [6] }, at(19, 0)), true);
    assert.equal(isReminderDue({ enabled: true, time: '19:00', days: [1, 2, 3] }, at(19, 0)), false);
  });

  it('time khong hop le -> khong due', () => {
    assert.equal(isReminderDue({ enabled: true, time: 'bad', days: [] }, at(19, 0)), false);
  });

  it('da gui trong ngay dia phuong -> khong gui lai', () => {
    const setting = {
      enabled: true,
      time: '19:00',
      days: [],
      last_sent_at: at(19, 0),
    };
    assert.equal(isReminderDue(setting, at(19, 2)), false);
    // Sang ngay hom sau thi lai gui binh thuong
    const tomorrow = new Date(Date.UTC(2026, 5, 14, 19, 0, 0));
    assert.equal(isReminderDue(setting, tomorrow), true);
  });

  it('so gio theo mui gio cua user, khong phai UTC', () => {
    const setting = { enabled: true, time: '19:00', days: [], tz_offset_minutes: VN };
    // 19:00 gio VN = 12:00 UTC
    assert.equal(isReminderDue(setting, at(12, 0)), true);
    assert.equal(isReminderDue(setting, at(19, 0)), false);
  });

  it('thu trong tuan cung tinh theo mui gio cua user', () => {
    // 23:30 UTC thu 6 (12/6/2026) = 06:30 sang thu 7 o VN
    const fridayLateUtc = new Date(Date.UTC(2026, 5, 12, 23, 30, 0));
    const setting = { enabled: true, time: '06:30', days: [6], tz_offset_minutes: VN };
    assert.equal(isReminderDue(setting, fridayLateUtc), true);
  });

  it('thieu tz_offset_minutes -> hieu la UTC (tuong thich ban ghi cu)', () => {
    assert.equal(isReminderDue({ enabled: true, time: '19:00', days: [] }, at(19, 0)), true);
  });

  it('gio nhac sat nua dem: cua so gui bu vat qua ngay moi', () => {
    // 00:01 ngay 14 van la gui bu cho lich 23:58 ngay 13
    const justAfterMidnight = new Date(Date.UTC(2026, 5, 14, 0, 1, 0));
    assert.equal(
      isReminderDue({ enabled: true, time: '23:58', days: [] }, justAfterMidnight),
      true
    );
  });

  it('gui bu qua nua dem van tinh la nhac cua ngay hom truoc', () => {
    const justAfterMidnight = new Date(Date.UTC(2026, 5, 14, 0, 1, 0));

    // days=[6] la thu 7 (ngay 13), khong phai chu nhat (ngay 14)
    assert.equal(
      isReminderDue({ enabled: true, time: '23:58', days: [6] }, justAfterMidnight),
      true
    );

    // Da gui luc 23:58 ngay 13 -> khong duoc gui lai luc 00:01 ngay 14
    assert.equal(
      isReminderDue(
        {
          enabled: true,
          time: '23:58',
          days: [],
          last_sent_at: new Date(Date.UTC(2026, 5, 13, 23, 58, 0)),
        },
        justAfterMidnight
      ),
      false
    );
  });

  it('qua xa gio nhac thi khong gui, khong nham voi truong hop vat nua dem', () => {
    // 12:00 cach 19:00 rat xa -> khong duoc coi la "vat qua nua dem"
    assert.equal(isReminderDue({ enabled: true, time: '19:00', days: [] }, at(12, 0)), false);
  });
});

describe('reminder.localDayKey', () => {
  it('doi ngay theo mui gio user', () => {
    // 23:00 UTC ngay 13 = 06:00 ngay 14 o VN
    const late = new Date(Date.UTC(2026, 5, 13, 23, 0, 0));
    assert.equal(localDayKey(late, 0), '2026-06-13');
    assert.equal(localDayKey(late, VN), '2026-06-14');
  });
});

describe('reminder.localDayRangeUtc', () => {
  it('bao tron ngay dia phuong cua user', () => {
    const { start, end } = localDayRangeUtc(at(12, 0), VN);
    // Ngay 13/6 o VN bat dau luc 17:00 UTC ngay 12/6
    assert.equal(start.toISOString(), '2026-06-12T17:00:00.000Z');
    assert.equal(end.toISOString(), '2026-06-13T17:00:00.000Z');
  });

  it('offset 0 -> trung ngay UTC', () => {
    const { start, end } = localDayRangeUtc(at(12, 0), 0);
    assert.equal(start.toISOString(), '2026-06-13T00:00:00.000Z');
    assert.equal(end.toISOString(), '2026-06-14T00:00:00.000Z');
  });
});

describe('reminder.buildReminderMessage', () => {
  it('streak >= 3 -> nhac den so ngay sap mat', () => {
    const message = buildReminderMessage(12, 'Nguyen Van Huy');
    assert.match(message.title, /12/);
    assert.match(message.body, /Huy/);
  });

  it('streak 1-2 -> van nhac den chuoi', () => {
    assert.match(buildReminderMessage(2).title, /2/);
  });

  it('streak 0 -> loi keu goi bat dau', () => {
    const message = buildReminderMessage(0);
    assert.match(message.title, /Bắt đầu/);
  });

  it('khong co ten -> body khong co dau phay lung lung', () => {
    const message = buildReminderMessage(5, '   ');
    assert.equal(message.body.includes(', '), false);
  });

  it('streak am hoac NaN -> coi nhu 0', () => {
    assert.equal(buildReminderMessage(-3).title, buildReminderMessage(0).title);
    assert.equal(buildReminderMessage(Number.NaN).title, buildReminderMessage(0).title);
  });
});
