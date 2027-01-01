import * as J from './jalali.js';
import { RULES, COUNTING, getRule, LAW } from './rules.js';
import { HOLIDAYS, HOLIDAY_SOURCES } from './holidays.js';
import { computeDeadline, makeHolidayChecker } from './calc.js';

const STORE_KEY = 'dadhesabPlus_v1';
const fa = J.fa;
const view = document.getElementById('view');

// ---------- storage ----------
const defaultState = () => ({ saved: [], extraHolidays: [], removedHolidays: [], thursdayOff: false });
function load() {
  try { return { ...defaultState(), ...(JSON.parse(localStorage.getItem(STORE_KEY) || '{}')) }; }
  catch { return defaultState(); }
}
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch { toast('ذخیره روی این دستگاه ممکن نشد'); } }
let state = load();
const holidayOpts = () => ({ extra: state.extraHolidays.map((h) => h.date), removed: state.removedHolidays, thursdayOff: state.thursdayOff });

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => J.todayJdn();
const longDate = (jdn) => J.formatLong(jdn);
const shortDate = (jdn) => J.formatShort(jdn);
const weekday = (jdn) => J.WEEKDAYS[J.weekdayIndex(jdn)];
const unitLabel = { day: 'روز', week: 'هفته', month: 'ماه' };
function periodLabel(p) { return p ? `${fa(p.n)} ${unitLabel[p.unit]}` : ''; }
let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
}
const BADGE = '<span class="badge">⚠ نیازمند کنترل حقوقی</span>';

const ICON = {
  scale: '<svg viewBox="0 0 48 48" width="48" height="48"><path d="M24 9v29M13 38h22" stroke="#1d3a5f" stroke-width="3" stroke-linecap="round"/><path d="M10 15h28" stroke="#1d3a5f" stroke-width="3" stroke-linecap="round"/><path d="M10 16v5M38 16v5" stroke="#1d3a5f" stroke-width="2"/><path d="M4 21a6 6 0 0 0 12 0z" fill="#f4a64a"/><path d="M32 21a6 6 0 0 0 12 0z" fill="#f4a64a"/><circle cx="24" cy="9" r="2.6" fill="#f4a64a"/></svg>',
  calendar: '<svg viewBox="0 0 48 48" width="48" height="48"><rect x="8" y="11" width="32" height="29" rx="6" fill="#fff" stroke="#1d3a5f" stroke-width="2.5"/><path d="M8 20h32" stroke="#1d3a5f" stroke-width="2.5"/><path d="M16 7v7M32 7v7" stroke="#f4a64a" stroke-width="3" stroke-linecap="round"/><rect x="14" y="25" width="6" height="6" rx="1.5" fill="#cfe6e4"/><rect x="22" y="25" width="6" height="6" rx="1.5" fill="#f4a64a"/><rect x="30" y="25" width="6" height="6" rx="1.5" fill="#cfe6e4"/><rect x="14" y="33" width="6" height="4" rx="1.5" fill="#cfe6e4"/></svg>',
  doc: '<svg viewBox="0 0 48 48" width="48" height="48"><rect x="11" y="6" width="26" height="36" rx="4" fill="#fff" stroke="#1d3a5f" stroke-width="2.5"/><path d="M17 16h14M17 22h14M17 28h9" stroke="#1d3a5f" stroke-width="2.5" stroke-linecap="round"/><circle cx="33" cy="34" r="6" fill="#f4a64a"/></svg>',
  globe: '<svg viewBox="0 0 48 48" width="48" height="48"><circle cx="24" cy="24" r="16" fill="#fff" stroke="#1d3a5f" stroke-width="2.5"/><path d="M8 24h32M24 8c6 6 6 26 0 32M24 8c-6 6-6 26 0 32" stroke="#1d3a5f" stroke-width="2" fill="none"/><circle cx="34" cy="14" r="4" fill="#f4a64a"/></svg>',
  home: '<svg viewBox="0 0 48 48" width="48" height="48"><path d="M8 24L24 10l16 14" stroke="#1d3a5f" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M13 22v16h22V22" fill="#fff" stroke="#1d3a5f" stroke-width="2.5"/><rect x="21" y="28" width="6" height="10" fill="#f4a64a"/></svg>',
  hourglass: '<svg viewBox="0 0 48 48" width="48" height="48"><path d="M14 7h20M14 41h20" stroke="#1d3a5f" stroke-width="3" stroke-linecap="round"/><path d="M16 8c0 10 8 11 8 16s-8 6-8 16h16c0-10-8-11-8-16s8-6 8-16z" fill="#fff" stroke="#1d3a5f" stroke-width="2.5"/><path d="M19 36c1-5 5-6 5-6s4 1 5 6z" fill="#f4a64a"/></svg>',
};

// ---------- navigation ----------
let screen = 'home';
let wiz = null;
function go(name) {
  screen = name;
  if (name === 'wizard') wiz = newWizard();
  render();
  window.scrollTo(0, 0);
}
function newWizard() {
  const t = J.d2j(today());
  return { step: 1, startJdn: today(), calY: t.jy, calM: t.jm, ruleId: null, startKind: null, residence: 'iran', serviceType: 'real', custom: { n: 10, unit: 'day' }, query: '', group: 'همه', typed: '', result: null };
}

function render() {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.nav === screen));
  const map = { home: renderHome, wizard: renderWizard, saved: renderSaved, holidays: renderHolidays, guide: renderGuide };
  view.innerHTML = `<div class="view fade-in">${(map[screen] || renderHome)()}</div>`;
  bind();
}

// ---------- calendar component ----------
function calendarHTML({ y, m, selected, rangeStart, rangeEnd, cta, id = 'cal' }) {
  const first = J.j2d(y, m, 1);
  const offset = J.weekdayIndex(first);
  const len = J.monthLength(y, m);
  const t = today();
  const checker = makeHolidayChecker(holidayOpts());
  let cells = '';
  for (let i = 0; i < offset; i++) cells += '<div class="day out"></div>';
  const total = offset + len;
  for (let d = 1; d <= len; d++) {
    const jdn = first + d - 1;
    const idx = offset + d - 1;
    const col = idx % 7; // 0 = Saturday (rightmost in RTL)
    const cls = ['day'];
    if (J.isFriday(jdn)) cls.push('friday');
    const hol = checker(jdn);
    if (hol && hol.kind !== 'friday') cls.push('holiday');
    if (jdn === t) cls.push('today');
    if (selected != null && jdn === selected) cls.push('sel');
    let label = '';
    if (rangeStart != null && rangeEnd != null && rangeEnd > rangeStart) {
      if (jdn === rangeStart) cls.push('range-start');
      else if (jdn === rangeEnd) cls.push('range-end');
      else if (jdn > rangeStart && jdn < rangeEnd) cls.push('in-range');
      if (col === 6) cls.push('row-end');
      if (col === 0) cls.push('row-start');
      // label in the middle of the range on the row that contains the middle day
      const mid = Math.round((rangeStart + rangeEnd) / 2);
      
    }
    cells += `<button type="button" class="${cls.join(' ')}" data-day="${jdn}" aria-label="${esc(longDate(jdn))}">${label}<span class="n">${fa(d)}</span></button>`;
  }
  const wd = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'].map((w, i) => `<div class="wd">${['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'][i]}</div>`).join('');
  return `<div class="cal" id="${id}">
    <div class="cal-head">
      <button type="button" class="cal-nav" data-cal="prev" aria-label="ماه قبل"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button>
      <div class="m">${J.MONTHS[m - 1]} ${fa(y)}</div>
      <button type="button" class="cal-nav" data-cal="next" aria-label="ماه بعد"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
    </div>
    <div class="cal-grid">${wd}${cells}</div>
    <div class="legend"><span><i style="background:#f4a64a"></i>تعطیل رسمی</span><span><i style="background:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.6)"></i>امروز</span>${rangeStart != null ? '<span><i style="background:#cfe6e4"></i>بازه مهلت</span>' : ''}</div>
    ${cta ? `<button type="button" class="btn btn-orange btn-block cta" data-action="${cta.action}">${cta.label}</button>` : ''}
  </div>`;
}

// ---------- HOME ----------
function upcoming() {
  const t = today();
  return savedDeadlines()
    .filter((s) => s.lastJdn >= t).sort((a, b) => a.lastJdn - b.lastJdn);
}
function savedDeadlines() {
  return state.saved.filter((s) => getRule(s.ruleId)).map((s) => ({
    ...s, article: getRule(s.ruleId).article, lastJdn: J.jdnFromKey(s.lastKey),
  }));
}

function renderHome() {
  const t = today();
  const up = upcoming();
  const next = up[0];
  let hero;
  if (next) {
    const rem = next.lastJdn - t;
    const total = Math.max(1, next.lastJdn - J.jdnFromKey(next.startKey));
    const pct = Math.max(0, Math.min(1, 1 - rem / total));
    const C = 2 * Math.PI * 32;
    hero = `<div class="hero">
      <div class="hero-row">
        <div>
          <div class="eyebrow">نزدیک‌ترین موعد شما</div>
          <div class="big">${esc(next.title || next.ruleTitle)}</div>
          <div class="meta">آخرین روز: ${longDate(next.lastJdn)}</div>
          <div style="margin-top:12px"><button class="btn btn-orange btn-sm" data-action="open-saved" data-id="${next.id}">مشاهده جزئیات</button></div>
        </div>
        <div class="ring"><svg viewBox="0 0 78 78"><circle class="track" cx="39" cy="39" r="32" fill="none" stroke-width="7"/><circle class="bar" cx="39" cy="39" r="32" fill="none" stroke-width="7" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg><div class="lbl">${rem === 0 ? 'امروز' : fa(rem) + ' روز'}</div></div>
      </div>
    </div>`;
  } else {
    hero = `<div class="hero">
      <div class="hero-row">
        <div>
          <div class="eyebrow">محاسبه مهلت‌های آیین دادرسی مدنی</div>
          <div class="desc">تاریخ ابلاغ را وارد کنید، نوع ابلاغیه را انتخاب کنید تا آخرین روز اقدام محاسبه شود.</div>
          <div style="margin-top:12px"><button class="btn btn-orange btn-sm" data-nav="wizard">شروع محاسبه</button></div>
        </div>
        <div style="width:84px;flex:none">${ICON.calendar}</div>
      </div>
    </div>`;
  }
  const tiles = [
    ['appeal', 'تجدیدنظرخواهی', '۲۰ روز / خارج: ۲ ماه', 'ماده ۳۳۶', ICON.scale],
    ['objection', 'واخواهی از حکم غیابی', '۲۰ روز از ابلاغ واقعی', 'ماده ۳۰۶', ICON.doc],
    ['cassation', 'فرجام‌خواهی', '۲۰ روز / خارج: ۲ ماه', getRule('cassation').article, ICON.scale],
    ['petition-defect', 'رفع نقص دادخواست', '۱۰ روز از ابلاغ', 'ماده ۵۴', ICON.doc],
  ].map(([id, title, s, art, ic]) => `<button class="tile" data-quick="${id}"><div><div class="t">${title}</div><div class="s">${s}</div><span class="art">${art}</span></div><div class="illo">${ic}</div></button>`).join('');

  const list = up.slice(0, 4);
  const timeline = list.length ? `<div class="timeline">${list.map((s) => {
    const rem = s.lastJdn - t;
    const j = J.d2j(s.lastJdn);
    return `<div class="tl-item"><div class="tl-time">${fa(j.jd)}<br>${J.MONTHS[j.jm - 1]}</div><div class="tl-dot"></div>
      <button class="tl-card" style="width:100%;text-align:right" data-action="open-saved" data-id="${s.id}"><div><div class="t">${esc(s.title || s.ruleTitle)}</div><div class="s">${weekday(s.lastJdn)} ${shortDate(s.lastJdn)} · ${esc(s.article)}</div></div><span class="tag">${rem === 0 ? 'امروز' : fa(rem) + ' روز مانده'}</span></button></div>`;
  }).join('')}</div>` : `<div class="card empty"><div>${ICON.scale}</div><div>هنوز موعدی ذخیره نکرده‌اید.</div><div class="small muted">پس از محاسبه، نتیجه را با یک عنوان دلخواه ذخیره کنید.</div></div>`;

  return `<div class="top"><div><h1>مُهلت‌یار</h1><div class="intro">آخرین روز اقدام در دادرسی مدنی را محاسبه کنید.</div><div class="sub">امروز ${longDate(t)}</div></div><div class="avatar">${ICON.calendar}</div></div>
  ${hero}
  <h2 class="section">اقدامات پرکاربرد</h2>
  <div class="tiles">${tiles}</div>
  <h2 class="section">مواعد پیش رو</h2>
  ${timeline}
  <div style="text-align:center">${BADGE}</div>
  <p class="disclaimer">این برنامه دستیار محاسبه است و جایگزین بررسی حقوقی نیست.</p>`;
}

// ---------- WIZARD ----------
function stepHeader(title, sub) {
  const names = ['تاریخ ابلاغ', 'نوع ابلاغیه / اقدام', 'محل اقامت', 'نتیجه'];
  return `<div class="wiz-head"><button class="back" data-action="wiz-back" aria-label="بازگشت"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><div><h1>${title}</h1><div class="sub">${sub}</div></div></div>
  <div class="steps">${[1, 2, 3, 4].map((i) => `<div class="st ${i < wiz.step ? 'done' : i === wiz.step ? 'cur' : ''}"><i></i></div>`).join('')}</div>
  <div class="step-label"><span>گام ${fa(wiz.step)} از ۴</span><span>${names[wiz.step - 1]}</span></div>`;
}

function renderWizard() {
  if (wiz.step === 1) return renderStep1();
  if (wiz.step === 2) return renderStep2();
  if (wiz.step === 3) return renderStep3();
  return renderResult();
}

function renderStep1() {
  return `${stepHeader('تاریخ ابلاغ', 'روزی که ابلاغیه به شما ابلاغ یا اعلام شد')}
  ${calendarHTML({ y: wiz.calY, m: wiz.calM, selected: wiz.startJdn, cta: { action: 'step-next', label: 'تأیید تاریخ و ادامه' } })}
  <div class="card">
    <div class="kv"><span class="k">تاریخ انتخاب‌شده</span><span class="v">${longDate(wiz.startJdn)}</span></div>
    <div class="field" style="margin-top:10px"><label for="typed">یا تاریخ را بنویسید (مثلاً ۱۴۰۵/۱۰/۱۱)</label>
    <div class="row"><input class="input" id="typed" inputmode="numeric" placeholder="۱۴۰۵/۱۰/۱۱" value="${esc(wiz.typed)}"><button class="btn btn-navy" style="flex:none" data-action="apply-typed">ثبت</button></div></div>
    <div class="row" style="margin-top:10px"><button class="btn btn-mint btn-sm" data-action="goto-today">برو به امروز</button></div>
  </div>`;
}

function renderStep2() {
  const groups = ['همه', ...new Set(RULES.map((r) => r.group))];
  const q = J.toLatinDigits(wiz.query).trim();
  const list = RULES.filter((r) => (wiz.group === 'همه' || r.group === wiz.group) && (!q || (r.title + r.article + r.group).includes(wiz.query.trim())));
  const tiles = list.map((r) => {
    const p = r.custom ? 'مدت دلخواه' : `${periodLabel(r.period)}${r.abroad === 'explicit' ? ' / خارج: ۲ ماه' : ''}`;
    return `<button class="tile ${wiz.ruleId === r.id ? 'selected' : ''}" data-rule="${r.id}"><div><div class="t">${r.title}</div><div class="s">${p}</div><span class="art">${r.article}</span></div></button>`;
  }).join('');
  const rule = wiz.ruleId ? getRule(wiz.ruleId) : null;
  const customBox = rule && rule.custom ? `<div class="card"><div class="field"><label>مدت دلخواه</label><div class="row"><input class="input" id="custom-n" inputmode="numeric" value="${fa(wiz.custom.n)}"><select class="input" id="custom-unit">${['day', 'week', 'month'].map((u) => `<option value="${u}" ${wiz.custom.unit === u ? 'selected' : ''}>${unitLabel[u]}</option>`).join('')}</select></div></div><p class="small muted" style="margin:8px 0 0">طبق ماده ۴۴۳، هر ماه ۳۰ روز و هر هفته ۷ روز حساب می‌شود.</p></div>` : '';
  return `${stepHeader('نوع ابلاغیه / اقدام', `مبدأ: ${longDate(wiz.startJdn)}`)}
  <div class="search"><svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input class="input" id="q" placeholder="جستجو، مثلاً کارشناس یا ۳۳۶" value="${esc(wiz.query)}"></div>
  <div class="chips">${groups.map((g) => `<button class="chip ${wiz.group === g ? 'on' : ''}" data-group="${g}">${g}</button>`).join('')}</div>
  <div class="tiles">${tiles || '<div class="empty" style="grid-column:1/-1">موردی پیدا نشد.</div>'}</div>
  ${customBox}
  <button class="btn btn-orange btn-block" data-action="step-next" ${wiz.ruleId ? '' : 'disabled'}>ادامه</button>`;
}

function renderStep3() {
  const rule = getRule(wiz.ruleId);
  const starts = rule.starts ? `<div class="card"><div class="field"><label>مبدأ محاسبه</label></div><div class="choice" style="margin-top:8px">${rule.starts.map((s) => `<button class="opt ${wiz.startKind === s.id ? 'selected' : ''}" data-start="${s.id}"><div><div class="t">${s.label}</div></div><span class="radio"></span></button>`).join('')}</div></div>` : '';
  const service = rule.serviceType ? `<div class="card"><div class="field"><label>نوع ابلاغ</label></div><div class="choice" style="margin-top:8px">
    <button class="opt ${wiz.serviceType === 'real' ? 'selected' : ''}" data-service="real"><div><div class="t">ابلاغ واقعی</div><div class="s">اوراق به خود شخص یا وکیل او تسلیم شده است.</div></div><span class="radio"></span></button>
    <button class="opt ${wiz.serviceType === 'legal' ? 'selected' : ''}" data-service="legal"><div><div class="t">ابلاغ قانونی</div><div class="s">ابلاغ به بستگان، الصاق یا ابلاغ در محل بدون دریافت توسط مخاطب.</div></div><span class="radio"></span></button>
  </div></div>` : '';
  const abroadTxt = rule.custom ? 'برای مهلت دلخواه، مدت واردشده شما استفاده می‌شود.' : rule.abroad === 'explicit' ? 'دو ماه (۶۰ روز) طبق متن همین ماده' : 'دو ماه طبق ماده ۴۴۶';
  return `${stepHeader('محل اقامت', `${rule.title} · ${rule.article}`)}
  <div class="card"><div class="field"><label>شخصی که مهلت برای اوست، مقیم کجاست؟</label></div><div class="choice" style="margin-top:8px">
    <button class="opt ${wiz.residence === 'iran' ? 'selected' : ''}" data-res="iran"><span class="ic">${ICON.home}</span><div><div class="t">داخل کشور</div><div class="s">${rule.custom ? 'مدت دلخواه شما' : 'مهلت: ' + periodLabel(rule.period)}</div></div><span class="radio"></span></button>
    <button class="opt ${wiz.residence === 'abroad' ? 'selected' : ''}" data-res="abroad"><span class="ic">${ICON.globe}</span><div><div class="t">خارج از کشور</div><div class="s">${abroadTxt}</div></div><span class="radio"></span></button>
  </div></div>
  ${starts}
  ${service}
  <button class="btn btn-orange btn-block" data-action="step-next">محاسبه آخرین روز اقدام</button>`;
}

function computeCurrent() {
  const rule = getRule(wiz.ruleId);
  return computeDeadline({
    ruleId: wiz.ruleId, startJdn: wiz.startJdn, residence: wiz.residence,
    serviceType: wiz.serviceType, startKind: wiz.startKind || (rule.starts ? rule.starts[0].id : null),
    custom: wiz.custom,
  }, holidayOpts());
}

function resultModel(r, title) {
  const t = today();
  const rem = r.lastJdn - t;
  const sj = J.d2j(r.startJdn);
  return { r, rem, sj, title };
}

function renderResult(savedItem) {
  const r = savedItem ? savedItem.computed : (wiz.result ||= computeCurrent());
  const rule = r.rule;
  const t = today();
  const rem = r.lastJdn - t;
  const remTxt = rem > 0 ? `${fa(rem)} روز مانده` : rem === 0 ? 'امروز آخرین روز است' : `${fa(-rem)} روز گذشته`;
  const startKind = rule.starts ? (rule.starts.find((s) => s.id === (savedItem ? savedItem.startKind : wiz.startKind)) || rule.starts[0]) : null;

  const steps = [];
  steps.push({ d: r.startJdn, t: 'روز مبدأ (ابلاغ / اعلام)', s: 'جزء مدت حساب نمی‌شود (ماده ۴۴۵)', navy: true });
  steps.push({ d: r.firstCountedJdn, t: 'آغاز شمارش مهلت', s: `روز اول از ${fa(r.days)} روز مهلت` });
  steps.push({ d: r.lastCountedJdn, t: `پایان ${fa(r.days)} روز مهلت`, s: 'روز پایانی مدت قانونی' });
  if (!r.skipped.length) {
    steps.push({ d: r.lastJdn, t: 'آخرین روز اقدام (روز اقدام)', s: 'ماده ۴۴۵: روز اقدام جزء مدت محسوب نمی‌شود', last: true });
  } else {
    steps.push({ d: r.rawLastJdn, t: 'روز اقدام محاسبه‌شده (تعطیل)', s: 'ماده ۴۴۵؛ چون تعطیل است به حساب نمی‌آید (ماده ۴۴۴)' });
    for (const s of r.skipped) steps.push({ d: s.jdn, t: `تعطیل: ${s.title}`, s: 'به حساب نمی‌آید (ماده ۴۴۴)' });
    steps.push({ d: r.lastJdn, t: 'آخرین روز اقدام', s: `${weekday(r.lastJdn)} ${shortDate(r.lastJdn)}`, last: true });
  }

  const laws = [];
  laws.push({ a: `${rule.article} — ${rule.title}`, q: rule.quote });
  if (r.abroad && rule.abroad === 'art446') laws.push({ a: COUNTING.m446.article, q: COUNTING.m446.text });
  laws.push({ a: COUNTING.m445.article, q: COUNTING.m445.text });
  if (r.period.unit !== 'day') laws.push({ a: COUNTING.m443.article, q: COUNTING.m443.text });
  if (r.skipped.length) laws.push({ a: COUNTING.m444.article, q: COUNTING.m444.text });

  const cal = J.d2j(r.lastJdn);
  const rangeNote = r.skipped.length ? `<div class="note">روز آخر محاسبه‌شده (${longDate(r.rawLastJdn)}) تعطیل بود و طبق ماده ۴۴۴ به ${longDate(r.lastJdn)} منتقل شد.</div>` : '';

  return `${savedItem ? `<div class="wiz-head"><button class="back" data-action="back-saved" aria-label="بازگشت"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><div><h1>${esc(savedItem.title || rule.title)}</h1><div class="sub">موعد ذخیره‌شده</div></div></div>` : stepHeader('نتیجه محاسبه', rule.title)}
  <div class="hero result-hero">
    <div style="margin-bottom:8px"><span class="badge dark">⚠ نیازمند کنترل حقوقی</span></div>
    <div class="k">آخرین روز اقدام</div>
    <div class="date">${fa(J.d2j(r.lastJdn).jd)} ${J.MONTHS[J.d2j(r.lastJdn).jm - 1]} ${fa(J.d2j(r.lastJdn).jy)}</div>
    <div class="wd">${weekday(r.lastJdn)}</div>
    <div class="count-pills"><span class="pill ${rem <= 3 ? 'orange' : ''}">${remTxt}</span><span class="pill">مهلت: ${fa(r.days)} روز</span></div>
  </div>
  <div class="card">
    <div class="kv"><span class="k">نوع اقدام</span><span class="v">${rule.title}</span></div>
    ${rule.duties ? `<div class="kv"><span class="k">تکالیف</span><span class="v">${rule.duties}</span></div>` : ''}
    <div class="kv"><span class="k">تاریخ مبدأ</span><span class="v">${longDate(r.startJdn)}</span></div>
    ${startKind ? `<div class="kv"><span class="k">نوع مبدأ</span><span class="v">${startKind.label}</span></div>` : ''}
    <div class="kv"><span class="k">محل اقامت</span><span class="v">${r.abroad ? 'خارج از کشور' : 'داخل کشور'}</span></div>
    ${rule.serviceType ? `<div class="kv"><span class="k">نوع ابلاغ</span><span class="v">${(savedItem ? savedItem.serviceType : wiz.serviceType) === 'legal' ? 'ابلاغ قانونی' : 'ابلاغ واقعی'}</span></div>` : ''}
    <div class="kv"><span class="k">مدت مهلت</span><span class="v">${periodLabel(r.period)} (${fa(r.days)} روز)</span></div>
    <div class="kv"><span class="k">مستند مدت</span><span class="v">${r.periodSource}</span></div>
  </div>
  ${calendarHTML({ y: calView?.y ?? cal.jy, m: calView?.m ?? cal.jm, selected: null, rangeStart: r.startJdn, rangeEnd: r.lastJdn, id: 'result-cal' })}
  ${rangeNote}
  <h2 class="section">نحوه شمارش</h2>
  <div class="card"><div class="timeline">${steps.map((s) => {
    const j = J.d2j(s.d);
    return `<div class="tl-item"><div class="tl-time">${fa(j.jd)}<br>${J.MONTHS[j.jm - 1]}</div><div class="tl-dot ${s.navy ? 'navy' : ''}"></div><div class="tl-card ${s.last ? '' : 'white'}"><div><div class="t">${esc(s.t)}</div><div class="s">${esc(s.s)} · ${weekday(s.d)}</div></div></div></div>`;
  }).join('')}</div>
  <p class="small muted" style="margin:4px 0 0;line-height:1.9">روش شمارش: روز مبدأ شمرده نمی‌شود؛ ${fa(r.days)} روز از روز بعد شمرده می‌شود و روز اقدام هم جزء مدت نیست؛ بنابراین آخرین روز = مبدأ + ${fa(r.days)} + ۱. ${COUNTING.opinion.text}</p></div>
  <h2 class="section">مستندات قانونی</h2>
  ${laws.map((l) => `<div class="law"><div class="a">${esc(l.a)}</div><p>«${esc(l.q)}»</p></div>`).join('')}
  ${r.warnings.map((w) => `<div class="warn">⚠ ${esc(w)}</div>`).join('')}
  ${r.notes.map((n) => `<div class="note">${esc(n)}</div>`).join('')}
  ${savedItem ? `<div class="actions"><button class="btn btn-orange" data-action="ics" data-id="${savedItem.id}">افزودن به تقویم گوشی</button><button class="btn btn-ghost" data-action="delete-saved" data-id="${savedItem.id}">حذف</button></div>` : `
  <div class="card"><div class="field"><label for="save-title">عنوان دلخواه برای ذخیره (اختیاری)</label><input class="input" id="save-title" placeholder="مثلاً پرونده الف — تجدیدنظر" maxlength="60"></div>
  <div class="actions" style="margin-top:10px"><button class="btn btn-orange" data-action="save-result">ذخیره در مواعد من</button><button class="btn btn-navy" data-action="ics">تقویم گوشی (.ics)</button></div></div>
  <button class="btn btn-mint btn-block" data-action="restart">محاسبه جدید</button>`}
  <p class="disclaimer">${BADGE}<br>نتیجه این برنامه صرفاً دستیار محاسبه است و نظر یا مشاوره حقوقی محسوب نمی‌شود. تاریخ ابلاغ، نوع ابلاغ، اقامت خارج از کشور، تعطیلات رسمی و قمری و مقررات خاص هر پرونده باید توسط وکیل یا مرجع صالح کنترل شود.</p>`;
}

let calView = null;
let savedDetail = null;

// ---------- SAVED ----------
function renderSaved() {
  if (savedDetail) {
    const item = state.saved.find((s) => s.id === savedDetail);
    if (item) return renderResult(hydrate(item));
    savedDetail = null;
  }
  const t = today();
  const items = savedDeadlines().sort((a, b) => a.lastJdn - b.lastJdn);
  const body = items.length ? `<div class="timeline">${items.map((s) => {
    const rem = s.lastJdn - t;
    const j = J.d2j(s.lastJdn);
    return `<div class="tl-item"><div class="tl-time">${fa(j.jd)}<br>${J.MONTHS[j.jm - 1]}</div><div class="tl-dot ${rem < 0 ? 'navy' : ''}"></div>
      <button class="tl-card ${rem < 0 ? 'white' : ''}" style="width:100%;text-align:right" data-action="open-saved" data-id="${s.id}"><div><div class="t">${esc(s.title || s.ruleTitle)}</div><div class="s">${esc(s.ruleTitle)} · ${weekday(s.lastJdn)} ${shortDate(s.lastJdn)}</div><div class="s">مبدأ: ${fa(s.startKey.replace(/-/g, '/'))} · ${esc(s.article)}</div></div><span class="tag">${rem > 0 ? fa(rem) + ' روز' : rem === 0 ? 'امروز' : 'گذشته'}</span></button></div>`;
  }).join('')}</div>` : `<div class="card empty"><div>${ICON.doc}</div><div>هنوز موعدی ذخیره نشده است.</div><button class="btn btn-orange btn-sm" style="margin-top:12px" data-nav="wizard">محاسبه جدید</button></div>`;
  return `<div class="top"><div><h1>مواعد <span class="accent">من</span></h1><div class="sub">فقط روی همین دستگاه ذخیره می‌شود</div></div><div class="avatar">${ICON.doc}</div></div>${body}
  <p class="disclaimer">اطلاعات ذخیره‌شده از گوشی شما خارج نمی‌شود. عنوان پرونده را طوری بنویسید که محرمانگی موکل حفظ شود.</p>`;
}

function hydrate(item) {
  // Recompute from stored inputs so holiday edits are reflected.
  const computed = computeDeadline({
    ruleId: item.ruleId, startJdn: J.jdnFromKey(item.startKey), residence: item.residence,
    serviceType: item.serviceType, startKind: item.startKind, custom: item.custom,
  }, holidayOpts());
  return { ...item, computed };
}

// ---------- HOLIDAYS ----------
let holYear = null;
function renderHolidays() {
  const y = holYear || Math.min(1406, Math.max(1405, J.d2j(today()).jy));
  const list = HOLIDAYS.filter((h) => h.date.startsWith(String(y)));
  const src = HOLIDAY_SOURCES[y];
  const rows = list.map((h) => {
    const jdn = J.jdnFromKey(h.date);
    const [, m, d] = h.date.split('-').map(Number);
    return `<div class="hol-row"><div class="dt">${fa(d)} ${J.MONTHS[m - 1]}</div><div class="grow small">${weekday(jdn)} · ${esc(h.title)}${h.lunar ? '<span class="tag-lunar">قمری</span>' : ''}${h.status === 'estimate' ? '<span class="tag-est">برآورد</span>' : ''}</div></div>`;
  }).join('');
  const extras = state.extraHolidays.length ? state.extraHolidays.map((h) => `<div class="hol-row"><div class="dt">${fa(h.date.replace(/-/g, '/'))}</div><div class="grow small">${esc(h.title || 'تعطیل اعلامی')}</div><button class="btn btn-ghost btn-sm" data-action="del-extra" data-date="${h.date}">حذف</button></div>`).join('') : '<div class="small muted">تعطیل اضافه‌ای ثبت نشده است.</div>';
  const removed = state.removedHolidays.length ? `<div class="small muted" style="margin-top:8px">روزهایی که شما «روز کاری» علامت زده‌اید: ${state.removedHolidays.map((d) => fa(d.replace(/-/g, '/'))).join('، ')} <button class="btn btn-ghost btn-sm" data-action="clear-removed">پاک کردن</button></div>` : '';
  return `<div class="top"><div><h1>تعطیلات <span class="accent">رسمی</span></h1><div class="sub">جمعه‌ها همیشه تعطیل حساب می‌شوند</div></div><div class="avatar">${ICON.home}</div></div>
  <div class="chips"><button class="chip ${y === 1405 ? 'on' : ''}" data-hy="1405">سال ۱۴۰۵</button><button class="chip ${y === 1406 ? 'on' : ''}" data-hy="1406">سال ۱۴۰۶</button></div>
  <div class="card"><div class="small" style="margin-bottom:6px;color:var(--navy);font-weight:700">${esc(src.title)}</div>${rows}</div>
  <div class="warn">تعطیلات قمری (با برچسب «قمری») به رؤیت هلال بستگی دارد و ممکن است یک روز جابه‌جا شود. موارد «برآورد» هنوز با رؤیت هلال تأیید نشده‌اند. ${y === 1406 ? 'برای شهادت حضرت فاطمه (س) در ۱۴۰۶ برخی سایت‌ها ۱۲ آبان نوشته‌اند، اما تقویم رسمی ژئوفیزیک ۱۱ آبان را نشان می‌دهد؛ برنامه ۱۱ آبان را مبنا گرفته است.' : ''}</div>
  <div class="card">
    <div class="switch ${state.thursdayOff ? 'on' : ''}" data-action="toggle-thursday"><div><div style="font-weight:700;color:var(--navy)">پنجشنبه‌ها تعطیل حساب شوند</div><div class="small muted">فقط اگر دادگاه یا مرجع مربوط پنجشنبه‌ها تعطیل است</div></div><div class="sw"></div></div>
  </div>
  <div class="card">
    <div style="font-weight:800;color:var(--navy);margin-bottom:8px">تعطیلی موردی (مثلاً آلودگی هوا یا تعطیلی اعلامی)</div>
    <div class="field"><label for="extra-date">تاریخ شمسی</label><input class="input" id="extra-date" inputmode="numeric" placeholder="۱۴۰۵/۱۱/۱۵"></div>
    <div class="field" style="margin-top:8px"><label for="extra-title">توضیح (اختیاری)</label><input class="input" id="extra-title" maxlength="50" placeholder="مثلاً تعطیلی آلودگی هوا"></div>
    <div class="actions" style="margin-top:10px"><button class="btn btn-orange" data-action="add-extra">افزودن تعطیل</button><button class="btn btn-ghost" data-action="add-removed">این روز کاری است</button></div>
    <div style="margin-top:10px">${extras}</div>${removed}
  </div>
  <p class="disclaimer">منبع ۱۴۰۵: جدول تعطیلات رسمی مرکز تقویم مؤسسه ژئوفیزیک دانشگاه تهران. منبع ۱۴۰۶: تقویم رسمی ۱۴۰۶ (نسخه نهایی) همان مرکز. برای سال‌های دیگر فقط جمعه‌ها لحاظ می‌شود و هشدار نمایش داده می‌شود.</p>`;
}

// ---------- GUIDE ----------
function renderGuide() {
  return `<div class="top"><div><h1>راهنما و <span class="accent">قواعد شمارش</span></h1><div class="sub">${LAW}</div></div><div class="avatar">${ICON.calendar}</div></div>
  <div class="card"><ol style="margin:0;padding-inline-start:20px;line-height:2;font-size:14px">
    <li>تاریخ ابلاغ را در تقویم انتخاب کنید یا بنویسید.</li>
    <li>نوع ابلاغیه یا اقدام را انتخاب کنید.</li>
    <li>داخل یا خارج کشور بودن و در صورت لزوم نوع ابلاغ را مشخص کنید.</li>
    <li>آخرین روز اقدام، نحوه شمارش و مستند قانونی نمایش داده می‌شود.</li>
  </ol></div>
  ${[COUNTING.m443, COUNTING.m445, COUNTING.m444, COUNTING.m446].map((c) => `<div class="law"><div class="a">${c.article}</div><p>«${c.text}»</p></div>`).join('')}
  <div class="note">برنامه روز مبدأ و روز اقدام را جزء مدت حساب نمی‌کند؛ یعنی آخرین روز = تاریخ مبدأ + مدت + ۱ روز (${COUNTING.opinion.article}: ${COUNTING.opinion.text}) سپس اگر آن روز تعطیل باشد به اولین روز کاری بعد منتقل می‌شود.</div>
  <div class="card"><div style="font-weight:800;color:var(--navy);margin-bottom:6px">نصب روی آیفون</div><div class="small" style="line-height:2">لینک را در Safari باز کنید، دکمه Share (مربع با فلش رو به بالا) را بزنید و «Add to Home Screen» را انتخاب کنید. پس از یک بار باز شدن، برنامه بدون اینترنت هم کار می‌کند.</div></div>
  <div class="card"><div style="font-weight:800;color:var(--navy);margin-bottom:6px">حریم خصوصی</div><div class="small" style="line-height:2">برنامه هیچ حساب کاربری، ورود یا آمارگیری ندارد. مواعد ذخیره‌شده و تعطیلات اضافه‌شده فقط در حافظه همین مرورگر/گوشی می‌مانند.</div></div>
  <p class="disclaimer">${BADGE}<br>این برنامه دستیار محاسبه است و جایگزین بررسی حقوقی نیست.</p>`;
}

// ---------- ICS ----------
function icsFor(item) {
  const r = item.computed;
  const g = J.d2g(r.lastJdn);
  const g2 = J.d2g(r.lastJdn + 1);
  const fmt = (x) => `${x.gy}${String(x.gm).padStart(2, '0')}${String(x.gd).padStart(2, '0')}`;
  const title = (item.title || r.rule.title).replace(/([,;\\])/g, '\\$1');
  const desc = `آخرین روز اقدام: ${longDate(r.lastJdn)} — ${r.rule.article} — نیازمند کنترل حقوقی. این یادآور دستیار محاسبه است و نظر حقوقی نیست.`;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//dadhesab-plus//FA', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${item.id || Date.now()}@dadhesab-plus`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${fmt(g)}`, `DTEND;VALUE=DATE:${fmt(g2)}`,
    `SUMMARY:آخرین روز ${title}`, `DESCRIPTION:${desc.replace(/([,;\\])/g, '\\$1')}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:یادآور موعد', 'TRIGGER:-P3D', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:یادآور موعد', 'TRIGGER:-P1D', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
function downloadIcs(item) {
  const blob = new Blob([icsFor(item)], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'moaed.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('فایل تقویم آماده شد');
}

function currentItemForExport() {
  if (screen === 'saved' && savedDetail) {
    const it = state.saved.find((s) => s.id === savedDetail);
    return it ? hydrate(it) : null;
  }
  const r = wiz.result || computeCurrent();
  const titleEl = document.getElementById('save-title');
  return { id: 'draft-' + Date.now(), title: titleEl ? titleEl.value.trim() : '', computed: r };
}

// ---------- events ----------
function parseTyped(str) {
  const s = J.toLatinDigits(str).trim().replace(/[\.\-]/g, '/');
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (y < 1300 || y > 1500 || !J.isValidJalali(y, mo, d)) return null;
  return J.j2d(y, mo, d);
}

function bind() {
  view.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => { savedDetail = null; calView = null; go(b.dataset.nav); }));
  view.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => {
    wiz = newWizard(); wiz.ruleId = b.dataset.quick; wiz.startKind = getRule(wiz.ruleId).starts?.[0].id ?? null; wiz.step = 1; screen = 'wizard'; render(); window.scrollTo(0, 0);
  }));
  view.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => {
    if (screen !== 'wizard' || wiz.step !== 1) return;
    wiz.startJdn = +b.dataset.day; wiz.typed = ''; render();
  }));
  view.querySelectorAll('[data-cal]').forEach((b) => b.addEventListener('click', () => {
    const dir = b.dataset.cal === 'next' ? 1 : -1;
    const inResult = b.closest('#result-cal');
    if (inResult) {
      const base = calView || (() => { const j = J.d2j((savedDetail ? hydrate(state.saved.find((s) => s.id === savedDetail)).computed : wiz.result).lastJdn); return { y: j.jy, m: j.jm }; })();
      let m = base.m + dir, y = base.y;
      if (m > 12) { m = 1; y++; } if (m < 1) { m = 12; y--; }
      calView = { y, m }; render(); return;
    }
    let m = wiz.calM + dir, y = wiz.calY;
    if (m > 12) { m = 1; y++; } if (m < 1) { m = 12; y--; }
    wiz.calY = y; wiz.calM = m; render();
  }));
  view.querySelectorAll('[data-rule]').forEach((b) => b.addEventListener('click', () => {
    wiz.ruleId = b.dataset.rule; wiz.startKind = null; wiz.result = null;
    const r = getRule(wiz.ruleId);
    if (r.starts) wiz.startKind = r.starts[0].id;
    render();
  }));
  view.querySelectorAll('[data-group]').forEach((b) => b.addEventListener('click', () => { wiz.group = b.dataset.group; render(); }));
  view.querySelectorAll('[data-res]').forEach((b) => b.addEventListener('click', () => { wiz.residence = b.dataset.res; wiz.result = null; render(); }));
  view.querySelectorAll('[data-start]').forEach((b) => b.addEventListener('click', () => { wiz.startKind = b.dataset.start; wiz.result = null; render(); }));
  view.querySelectorAll('[data-service]').forEach((b) => b.addEventListener('click', () => { wiz.serviceType = b.dataset.service; wiz.result = null; render(); }));
  view.querySelectorAll('[data-hy]').forEach((b) => b.addEventListener('click', () => { holYear = +b.dataset.hy; render(); }));
  const q = document.getElementById('q');
  if (q) q.addEventListener('input', () => { wiz.query = q.value; const pos = q.selectionStart; render(); const nq = document.getElementById('q'); nq.focus(); try { nq.setSelectionRange(pos, pos); } catch {} });
  const typed = document.getElementById('typed');
  if (typed) typed.addEventListener('input', () => { wiz.typed = typed.value; });
  const cn = document.getElementById('custom-n');
  if (cn) cn.addEventListener('change', () => { const n = +J.toLatinDigits(cn.value); if (n > 0) wiz.custom.n = n; wiz.result = null; });
  const cu = document.getElementById('custom-unit');
  if (cu) cu.addEventListener('change', () => { wiz.custom.unit = cu.value; wiz.result = null; });

  view.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => onAction(b.dataset.action, b)));
}

function onAction(action, el) {
  if (action === 'step-next') {
    if (wiz.step === 2 && !wiz.ruleId) return;
    if (wiz.step === 2 && getRule(wiz.ruleId).custom) {
      const cn = document.getElementById('custom-n');
      const n = cn ? +J.toLatinDigits(cn.value) : wiz.custom.n;
      if (!(n > 0)) { toast('مدت دلخواه را درست وارد کنید'); return; }
      wiz.custom.n = n;
    }
    if (wiz.step === 3) { wiz.result = computeCurrent(); calView = null; }
    wiz.step = Math.min(4, wiz.step + 1);
    render(); window.scrollTo(0, 0);
  } else if (action === 'wiz-back') {
    if (wiz.step === 1) { go('home'); return; }
    wiz.step -= 1; if (wiz.step < 4) wiz.result = null; render(); window.scrollTo(0, 0);
  } else if (action === 'apply-typed') {
    const jdn = parseTyped(wiz.typed);
    if (jdn == null) { toast('تاریخ معتبر نیست. نمونه: ۱۴۰۵/۱۰/۱۱'); return; }
    wiz.startJdn = jdn; const j = J.d2j(jdn); wiz.calY = j.jy; wiz.calM = j.jm; render();
  } else if (action === 'goto-today') {
    wiz.startJdn = today(); const j = J.d2j(today()); wiz.calY = j.jy; wiz.calM = j.jm; render();
  } else if (action === 'restart') {
    go('wizard');
  } else if (action === 'save-result') {
    const r = wiz.result || computeCurrent();
    const titleEl = document.getElementById('save-title');
    const item = {
      id: 'm' + Date.now().toString(36), title: titleEl ? titleEl.value.trim() : '',
      ruleId: r.rule.id, ruleTitle: r.rule.title, article: r.rule.article,
      startKey: J.keyFromJdn(r.startJdn), lastKey: J.keyFromJdn(r.lastJdn),
      residence: wiz.residence, serviceType: wiz.serviceType, startKind: wiz.startKind, custom: r.rule.custom ? { ...wiz.custom } : null,
      createdAt: Date.now(),
    };
    state.saved.push(item); save(); toast('در «مواعد من» ذخیره شد');
  } else if (action === 'ics') {
    const item = currentItemForExport();
    if (item) downloadIcs(item);
  } else if (action === 'open-saved') {
    savedDetail = el.dataset.id; screen = 'saved'; calView = null; render(); window.scrollTo(0, 0);
  } else if (action === 'back-saved') {
    savedDetail = null; render();
  } else if (action === 'delete-saved') {
    state.saved = state.saved.filter((s) => s.id !== el.dataset.id); save(); savedDetail = null; toast('حذف شد'); render();
  } else if (action === 'toggle-thursday') {
    state.thursdayOff = !state.thursdayOff; save(); render();
  } else if (action === 'add-extra' || action === 'add-removed') {
    const d = parseTyped(document.getElementById('extra-date').value);
    if (d == null) { toast('تاریخ معتبر نیست. نمونه: ۱۴۰۵/۱۱/۱۵'); return; }
    const key = J.keyFromJdn(d);
    if (action === 'add-extra') {
      const title = document.getElementById('extra-title').value.trim();
      state.extraHolidays = state.extraHolidays.filter((h) => h.date !== key);
      state.extraHolidays.push({ date: key, title });
      state.removedHolidays = state.removedHolidays.filter((k) => k !== key);
      toast('تعطیل اضافه شد');
    } else {
      if (!state.removedHolidays.includes(key)) state.removedHolidays.push(key);
      state.extraHolidays = state.extraHolidays.filter((h) => h.date !== key);
      toast('این روز کاری حساب می‌شود');
    }
    save(); render();
  } else if (action === 'del-extra') {
    state.extraHolidays = state.extraHolidays.filter((h) => h.date !== el.dataset.date); save(); render();
  } else if (action === 'clear-removed') {
    state.removedHolidays = []; save(); render();
  }
}

document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { savedDetail = null; calView = null; go(b.dataset.nav); }));
render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
