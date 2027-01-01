// Deadline engine — CPC arts. 443–446.
import { d2j, keyFromJdn, isFriday, weekdayIndex } from './jalali.js';
import { getHoliday, isCoveredYear } from './holidays.js';
import { getRule } from './rules.js';

/** Convert a period to days. Art. 443: a month = 30 days, a week = 7 days. */
export function periodToDays(period) {
  const n = Number(period.n);
  if (!Number.isFinite(n) || n <= 0) throw new Error('مدت نامعتبر است');
  if (period.unit === 'day') return Math.round(n);
  if (period.unit === 'week') return Math.round(n * 7);
  if (period.unit === 'month') return Math.round(n * 30);
  throw new Error('واحد نامعتبر است');
}

/**
 * Holiday lookup.
 * extra: Jalali keys the user marked as holidays.
 * removed: keys the user marked as working days (overrides official table / Friday).
 */
export function makeHolidayChecker({ extra = [], removed = [], thursdayOff = false } = {}) {
  const ex = new Set(extra);
  const rm = new Set(removed);
  return (jdn) => {
    const key = keyFromJdn(jdn);
    if (rm.has(key)) return null;
    if (ex.has(key)) return { key, title: 'تعطیل اعلامی شما', kind: 'user' };
    const h = getHoliday(key);
    if (h) return { key, title: h.title, kind: h.status === 'estimate' ? 'estimate' : 'official', lunar: h.lunar };
    if (isFriday(jdn)) return { key, title: 'جمعه', kind: 'friday' };
    if (thursdayOff && weekdayIndex(jdn) === 5) return { key, title: 'پنجشنبه (تعطیل دادگاه)', kind: 'thursday' };
    return null;
  };
}

export function rollForward(jdn, isHoliday) {
  const skipped = [];
  let d = jdn;
  let guard = 0;
  while (isHoliday(d) && guard < 60) {
    skipped.push({ jdn: d, ...isHoliday(d) });
    d += 1;
    guard += 1;
  }
  return { jdn: d, skipped };
}

/**
 * Compute the last day to act.
 * input: { ruleId, startJdn, residence: 'iran'|'abroad', serviceType?: 'real'|'legal',
 *          startKind?, custom?: {n, unit} }
 */
export function computeDeadline(input, holidayOpts = {}) {
  const rule = getRule(input.ruleId);
  if (!rule) throw new Error('نوع اقدام نامعتبر است');
  const warnings = [];
  const notes = [...(rule.notes || [])];
  const basis = [];
  const abroad = input.residence === 'abroad';

  let period;
  let periodSource;
  if (rule.custom) {
    period = input.custom || { n: 10, unit: 'day' };
    periodSource = 'طبق تعیین دادگاه';
  } else if (abroad) {
    if (rule.abroad === 'explicit') {
      period = rule.abroadPeriod;
      periodSource = rule.article + ' (مقیم خارج از کشور)';
    } else {
      period = { n: 2, unit: 'month' };
      periodSource = 'ماده ۴۴۶ (مقیم خارج از کشور)';
      if (rule.abroadUnclear) warnings.push('اعمال ماده ۴۴۶ بر این مورد قطعی نیست؛ نتیجه برای مقیم خارج از کشور را حتماً کنترل کنید.');
    }
  } else {
    period = rule.period;
    periodSource = rule.article;
  }
  const days = periodToDays(period);
  basis.push('ماده ۴۴۳');

  const startJdn = input.startJdn;
  // Art. 445: the day of service/notification and the day of action are not counted.
  const rawLast = startJdn + days + 1;
  basis.push('ماده ۴۴۵');

  const isHoliday = makeHolidayChecker(holidayOpts);
  const rolled = rollForward(rawLast, isHoliday);
  if (rolled.skipped.length) basis.push('ماده ۴۴۴');

  const years = new Set([d2j(startJdn).jy, d2j(rawLast).jy, d2j(rolled.jdn).jy]);
  for (const y of years) {
    if (!isCoveredYear(y)) warnings.push('جدول تعطیلات رسمی سال ' + y + ' در برنامه نیست؛ فقط جمعه‌ها لحاظ شد. تعطیلات رسمی آن سال را خودتان بررسی یا به‌عنوان تعطیل اضافه کنید.');
  }
  const lunarHits = [];
  for (let d = rawLast - 1; d <= rolled.jdn; d++) {
    const h = getHoliday(keyFromJdn(d));
    if (h && h.lunar) lunarHits.push(h);
  }
  if (lunarHits.length) {
    const est = lunarHits.some((h) => h.status === 'estimate');
    warnings.push('در محدوده روز آخر، تعطیلی قمری وجود دارد (' + lunarHits.map((h) => h.title).join('، ') + '). تاریخ تعطیلات قمری به رؤیت هلال بستگی دارد و ممکن است یک روز جابه‌جا شود' + (est ? '؛ عید فطر ۱۴۰۶ در فهرست منتشرشده «برآورد» علامت خورده است' : '') + '.');
  }
  if (rolled.skipped.some((s) => s.kind === 'user')) notes.push('تعطیل اعلامی شما در انتقال روز آخر اثر داشته است.');

  if (rule.serviceType && input.serviceType === 'legal') {
    warnings.push('ابلاغ قانونی: طبق تبصره ۱ ماده ۳۰۶، اگر ابلاغ واقعی ممکن نبوده و ابلاغ قانونی انجام شده باشد، آن ابلاغ معتبر است؛ اما اگر حکم ابلاغ واقعی نشده و محکوم‌علیه مدعی عدم اطلاع از مفاد رأی باشد، می‌تواند دادخواست واخواهی بدهد و دادگاه ابتدا درباره قبول یا رد آن تصمیم می‌گیرد. اگر تاریخ اطلاع شما با تاریخ ابلاغ قانونی فرق دارد، مبدأ را تاریخ اطلاع وارد کنید. این حالت اختلافی است.');
  }

  const start = rule.starts && input.startKind ? rule.starts.find((s) => s.id === input.startKind) : null;
  if (start && start.note) notes.push(start.note);

  return {
    rule, period, days, periodSource, abroad,
    startJdn,
    firstCountedJdn: startJdn + 1,
    lastCountedJdn: startJdn + days,
    rawLastJdn: rawLast,
    lastJdn: rolled.jdn,
    skipped: rolled.skipped,
    basis: [...new Set(basis)],
    warnings,
    notes,
  };
}

export const daysRemaining = (lastJdn, todayJdn) => lastJdn - todayJdn;
