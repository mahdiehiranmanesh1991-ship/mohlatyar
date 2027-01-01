import { RULES, getRule } from '../site/js/rules.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { j2d, d2j, g2d, d2g, isLeapJalali, monthLength, weekdayIndex, keyFromJdn, jdnFromKey, WEEKDAYS } from '../site/js/jalali.js';
import { computeDeadline, periodToDays, makeHolidayChecker } from '../site/js/calc.js';

const J = (y, m, d) => j2d(y, m, d);
const K = (jdn) => keyFromJdn(jdn);
const run = (ruleId, key, extra = {}, hol = {}) => computeDeadline({ ruleId, startJdn: jdnFromKey(key), residence: 'iran', ...extra }, hol);

test('Jalali <-> Gregorian anchors', () => {
  assert.deepEqual(d2g(J(1405, 1, 1)), { gy: 2026, gm: 3, gd: 21 });
  assert.deepEqual(d2g(J(1406, 1, 1)), { gy: 2027, gm: 3, gd: 21 });
  assert.deepEqual(d2g(J(1404, 1, 1)), { gy: 2025, gm: 3, gd: 21 });
  assert.deepEqual(d2j(g2d(2027, 1, 1)), { jy: 1405, jm: 10, jd: 11 });
  for (let jdn = J(1395, 1, 1); jdn < J(1410, 1, 1); jdn += 1) {
    const j = d2j(jdn);
    assert.equal(J(j.jy, j.jm, j.jd), jdn);
  }
});

test('leap years and month lengths', () => {
  assert.equal(isLeapJalali(1399), true);
  assert.equal(isLeapJalali(1403), true);
  assert.equal(isLeapJalali(1404), false);
  assert.equal(isLeapJalali(1405), false);
  assert.equal(isLeapJalali(1408), true);
  assert.equal(monthLength(1403, 12), 30);
  assert.equal(monthLength(1404, 12), 29);
  assert.equal(monthLength(1405, 1), 31);
  assert.equal(monthLength(1405, 7), 30);
  assert.equal(J(1403, 12, 30) + 1, J(1404, 1, 1));
  assert.equal(J(1404, 12, 29) + 1, J(1405, 1, 1));
  assert.throws(() => jdnFromKey('1404-12-30'));
});

test('weekdays: Iranian week starts Saturday', () => {
  // 1405/01/01 was Saturday (official holiday table), 1406/01/01 Sunday
  assert.equal(WEEKDAYS[weekdayIndex(J(1405, 1, 1))], 'شنبه');
  assert.equal(WEEKDAYS[weekdayIndex(J(1406, 1, 1))], 'یکشنبه');
  assert.equal(WEEKDAYS[weekdayIndex(J(1405, 10, 11))], 'جمعه'); // 2027-01-01 Friday
});

test('art 443: month = 30 days, week = 7 days', () => {
  assert.equal(periodToDays({ n: 1, unit: 'month' }), 30);
  assert.equal(periodToDays({ n: 2, unit: 'month' }), 60);
  assert.equal(periodToDays({ n: 1, unit: 'week' }), 7);
});

test('advisory 7/1400/1052: service 1400/4/10 + 20 days => 1400/4/31', () => {
  const r = run('appeal', '1400-04-10');
  assert.equal(K(r.rawLastJdn), '1400-04-31');
  assert.equal(K(r.lastJdn), '1400-04-31');
});

test('worked example: service 25 Mordad 1405 + 20 => 15 Shahrivar 1405 (Tuesday)', () => {
  const r = run('appeal', '1405-05-25');
  assert.equal(K(r.lastJdn), '1405-06-15');
  assert.equal(WEEKDAYS[weekdayIndex(r.lastJdn)], 'یکشنبه');
});

test('10-day defect notice: service 1405/10/11 => 1405/10/22', () => {
  // 11 Dey + 11 = 22 Dey; 22 Dey 1405 is Thursday (16 Dey is Wednesday, holiday)
  const r = run('petition-defect', '1405-10-11');
  assert.equal(K(r.lastJdn), '1405-10-22');
});

test('holiday shift (art 444): last day Friday moves to Saturday', () => {
  // Choose start so raw last day is Friday 1405/10/11.
  // raw = start + 21 => start = 1405/09/20 (Azar has 30 days): 20 Azar + 21 = 11 Dey.
  const r = run('appeal', '1405-09-20');
  assert.equal(K(r.rawLastJdn), '1405-10-11');
  assert.equal(K(r.lastJdn), '1405-10-12');
  assert.equal(r.skipped[0].title, 'جمعه');
});

test('holiday shift across Nowruz 1406: consecutive holidays', () => {
  // raw last = 1406/01/01 (Sunday, Nowruz). 1..4 Farvardin holidays, 5 Farvardin = Thursday? 1 Farvardin Sunday => 5 = Thursday.
  // start = raw - 21. 1406/01/01 minus 21 = 1405/12/08 (Esfand 1405 has 29 days): 29-21 = 8 => 1405/12/08 + 21 = 1405/12/29, +1 = 1406/01/01.
  const r = run('appeal', '1405-12-09');
  assert.equal(K(r.rawLastJdn), '1406-01-01');
  assert.equal(K(r.lastJdn), '1406-01-05');
  assert.equal(r.skipped.length, 4);
});

test('official holiday midweek: 1405/10/16 (Wednesday, Mab\'ath) shifts to 17 Dey', () => {
  // raw = 1405/10/16 => start = 16 Dey - 11 for 10-day period
  const r = run('petition-defect', '1405-10-05');
  assert.equal(K(r.rawLastJdn), '1405-10-16');
  assert.equal(K(r.lastJdn), '1405-10-17');
  assert.match(r.skipped[0].title, /مبعث/);
  assert.ok(r.warnings.some((w) => w.includes('قمری')));
});

test('domestic vs abroad', () => {
  const dom = run('appeal', '1405-07-01');
  const abr = run('appeal', '1405-07-01', { residence: 'abroad' });
  assert.equal(dom.days, 20);
  assert.equal(abr.days, 60);
  assert.equal(K(dom.rawLastJdn), K(jdnFromKey('1405-07-01') + 21));
  assert.equal(abr.rawLastJdn, jdnFromKey('1405-07-01') + 61);
  // 10-day rule becomes 2 months abroad via art 446
  const d2 = run('petition-defect', '1405-07-01', { residence: 'abroad' });
  assert.equal(d2.days, 60);
  assert.match(d2.periodSource, /۴۴۶/);
  const w = run('expert-fee', '1405-07-01');
  assert.equal(w.days, 7);
  const m = run('notice-fee', '1405-07-01');
  assert.equal(m.days, 30);
});

test('user extra holiday and removed holiday', () => {
  const base = run('appeal', '1405-05-25'); // 1405/06/15 Tuesday
  const extra = run('appeal', '1405-05-25', {}, { extra: ['1405-06-15'] });
  assert.equal(K(extra.lastJdn), '1405-06-16');
  const fri = run('appeal', '1405-09-20'); // shifted to 12 Dey
  const removed = run('appeal', '1405-09-20', {}, { removed: ['1405-10-11'] });
  assert.equal(K(fri.lastJdn), '1405-10-12');
  assert.equal(K(removed.lastJdn), '1405-10-11');
});

test('outside holiday table warns', () => {
  const r = run('appeal', '1408-02-01');
  assert.ok(r.warnings.some((w) => w.includes('۱۴۰۸') || w.includes('1408')));
});

test('custom period', () => {
  const r = run('custom', '1405-07-01', { custom: { n: 2, unit: 'week' } });
  assert.equal(r.days, 14);
  assert.equal(r.rawLastJdn, jdnFromKey('1405-07-01') + 15);
});

test('legal service warning for default judgment', () => {
  const r = run('objection', '1405-07-01', { serviceType: 'legal' });
  assert.ok(r.warnings.some((w) => w.includes('ابلاغ قانونی')));
});

test('leap day boundary 1403', () => {
  // start 1403/12/15 + 20 => raw = 1403/12/15 + 21 = 1404/01/06
  const r = run('appeal', '1403-12-15');
  assert.equal(r.rawLastJdn, J(1403, 12, 15) + 21);
  assert.equal(K(r.rawLastJdn), '1404-01-06');
});

test('reviewed citations, origins and result labels', () => {
  const date = '1405-05-25';
  for (const [id, article, starts, days] of [
    ['cassation', 'مواد ۳۹۷، ۳۹۸ و ۳۹۹', ['conflict'], 20],
    ['retrial', 'مواد ۴۲۷ تا ۴۳۰', ['conflict', 'forgery', 'hidden-doc'], 20],
    ['notice-fee', 'ماده ۵۵', ['office-notice', 'rejection'], 30],
  ]) {
    for (const startKind of starts) {
      const result = run(id, date, { startKind });
      assert.equal(result.rule.article, article);
      const start = result.rule.starts.find(s => s.id === startKind);
      assert.ok(start);
      if (start.note) assert.ok(result.notes.includes(start.note));
      assert.equal(result.rawLastJdn, jdnFromKey(date) + days + 1);
    }
  }
  assert.doesNotMatch(run('appeal-answer', date).rule.quote, /تجدیدنظرخوانده/);
  assert.throws(() => run('prosecutor-cassation', date), /نامعتبر/);
  assert.match(run('interim-suit', date).rule.duties, /تقدیم دادخواست اصل دعوا، و تسلیم گواهی آن به دادگاه صادرکنندهٔ دستور موقت/);
  const custom = run('custom', date, { residence: 'abroad', custom: { n: 3, unit: 'day' } });
  assert.equal(custom.days, 3);
  assert.equal(custom.rule.article, 'مواد ۴۴۲ تا ۴۴۵');
  assert.equal(custom.periodSource, 'طبق تعیین دادگاه');
});

test('article 55 keeps office notice first and offers rejection of legal aid as a distinct origin', () => {
  const rule = getRule('notice-fee');
  assert.deepEqual(rule.starts.map(({ id, label }) => [id, label]), [
    ['office-notice', 'تاریخ ابلاغ اخطاریه دفتر'],
    ['rejection', 'در صورت تقدیم دادخواست اعسار، از تاریخ ابلاغ دادنامه رد اعسار'],
  ]);
  const result = run(rule.id, '1405-07-10', { startKind: 'rejection' });
  assert.equal(K(result.startJdn), '1405-07-10');
  assert.equal(result.days, 30);
  assert.equal(K(result.rawLastJdn), '1405-08-11');
});

test('removed cassation route cannot reappear under a different rule ID', () => {
  assert.equal(getRule('prosecutor-cassation'), null);
  assert.doesNotMatch(JSON.stringify(RULES), /دادستان کل|۳۸[۷۸۹]|38[789]/);
});
