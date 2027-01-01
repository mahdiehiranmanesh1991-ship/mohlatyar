import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8791/'
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parents[1] / 'screenshots'
OUT.mkdir(parents=True, exist_ok=True)
res = {'errors': [], 'checks': []}
def check(name, cond, detail=''):
    res['checks'].append({'name': name, 'ok': bool(cond), 'detail': str(detail)[:300]})
    print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(detail)[:300] if detail else ''))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv('CHROME_PATH'), channel='chrome' if not os.getenv('CHROME_PATH') else None)
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='fa-IR', timezone_id='Asia/Tehran')
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: res['errors'].append(str(e)))
    pg.on('console', lambda m: res['errors'].append(m.text) if m.type == 'error' else None)
    pg.goto(BASE, wait_until='networkidle')
    check('rtl', pg.evaluate('getComputedStyle(document.body).direction') == 'rtl')
    check('font loaded', pg.evaluate("document.fonts.check('16px Vazirmatn')"))
    pg.screenshot(path=f'{OUT}/01-home.png')
    # start wizard
    pg.click('.tab.plus')
    pg.wait_for_selector('.cal')
    pg.screenshot(path=f'{OUT}/02-calendar-step1.png')
    # type a date
    pg.fill('#typed', '۱۴۰۵/۰۵/۲۵')
    pg.click('[data-action="apply-typed"]')
    txt = pg.inner_text('.card .kv .v')
    check('typed date applied', '۲۵ مرداد' in txt, txt)
    pg.click('[data-action="step-next"]')
    pg.wait_for_selector('[data-rule]')
    pg.screenshot(path=f'{OUT}/03-type-selection-step2.png')
    pg.click('[data-rule="appeal"]')
    pg.click('[data-action="step-next"]')
    pg.wait_for_selector('[data-res]')
    pg.screenshot(path=f'{OUT}/04-residence-step3.png')
    pg.click('[data-action="step-next"]')
    pg.wait_for_selector('.result-hero')
    hero = pg.inner_text('.result-hero')
    check('appeal result 15 Shahrivar', '۱۵ شهریور ۱۴۰۵' in hero, hero)
    check('badge present', 'نیازمند کنترل حقوقی' in pg.inner_text('body'))
    pg.screenshot(path=f'{OUT}/05-result.png')
    # save
    pg.fill('#save-title', 'پرونده نمونه — تجدیدنظر')
    pg.click('[data-action="save-result"]')
    with pg.expect_download() as dl:
        pg.click('[data-action="ics"]')
    d = dl.value
    path = d.path()
    content = open(path, encoding='utf-8').read()
    check('ics download', 'BEGIN:VEVENT' in content and 'DTSTART;VALUE=DATE:20260906' in content, content[:400])
    # abroad
    pg.click('[data-action="wiz-back"]')
    pg.click('[data-res="abroad"]')
    pg.click('[data-action="step-next"]')
    hero = pg.inner_text('.result-hero')
    body = pg.inner_text('body')
    check('abroad uses 60 days', '۶۰ روز' in hero, hero)
    # saved list
    pg.click('.tab[data-nav="saved"]')
    pg.wait_for_timeout(300)
    check('saved item listed', 'پرونده نمونه' in pg.inner_text('body'))
    pg.screenshot(path=f'{OUT}/06-saved-timeline.png')
    pg.reload(wait_until='networkidle')
    pg.click('.tab[data-nav="saved"]')
    check('saved persists after reload', 'پرونده نمونه' in pg.inner_text('body'))
    # add a future deadline so the home countdown appears
    pg.click('.tab.plus')
    pg.click('[data-action="goto-today"]')
    pg.click('[data-action="step-next"]')
    pg.click('[data-rule="cassation"]')
    pg.click('[data-action="step-next"]')
    pg.click('[data-action="step-next"]')
    pg.fill('#save-title', 'فرجام — پرونده نمونه')
    pg.click('[data-action="save-result"]')
    pg.click('.tab[data-nav="home"]')
    pg.wait_for_timeout(400)
    check('home countdown shows saved', 'نزدیک‌ترین موعد شما' in pg.inner_text('body'))
    pg.screenshot(path=f'{OUT}/07-home-countdown.png')
    # legal service warning
    pg.click('.tab.plus')
    pg.fill('#typed', '1405/10/11'); pg.click('[data-action="apply-typed"]')
    pg.click('[data-action="step-next"]')
    pg.click('[data-rule="objection"]')
    pg.click('[data-action="step-next"]')
    pg.click('[data-service="legal"]')
    pg.click('[data-action="step-next"]')
    check('legal service warning', 'ابلاغ قانونی' in pg.inner_text('body'))
    pg.screenshot(path=f'{OUT}/08-result-legal-service.png')
    # holidays
    pg.click('.tab[data-nav="holidays"]')
    pg.click('[data-hy="1406"]')
    hb = pg.inner_text('body')
    check('1406 holidays listed', '۱۱ آبان' in hb and 'برآورد' in hb)
    pg.screenshot(path=f'{OUT}/09-holidays.png')
    pg.click('.tab[data-nav="guide"]')
    pg.screenshot(path=f'{OUT}/10-guide.png')
    # horizontal overflow
    pg.click('.tab[data-nav="home"]')
    check('no horizontal overflow', pg.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), pg.evaluate('document.documentElement.scrollWidth'))
    # offline
    pg.wait_for_timeout(1500)
    ctx.set_offline(True)
    try:
        pg.reload(wait_until='load')
        check('offline reload works', pg.inner_text('h1') == 'مُهلت‌یار' and 'نزدیک‌ترین موعد شما' in pg.inner_text('body'))
    except Exception as e:
        check('offline reload works', False, e)
    ctx.set_offline(False)
    # manifest
    m = pg.evaluate("fetch('./manifest.json').then(r=>r.json())")
    check('manifest standalone', m.get('display') == 'standalone', m.get('display'))

    for rule, origin, expected in [
        ('cassation', 'conflict', 'آخرین ابلاغ هر یک از دو حکم مغایر'),
        ('retrial', 'conflict', 'ماده ۴۲۸'),
        ('retrial', 'forgery', 'ماده ۴۲۹'),
        ('retrial', 'hidden-doc', 'ماده ۴۳۰'),
        ('notice-fee', 'office-notice', 'تاریخ ابلاغ اخطاریه دفتر'),
        ('notice-fee', 'rejection', 'از تاریخ ابلاغ دادنامه رد اعسار'),
        ('interim-suit', None, 'تقدیم دادخواست اصل دعوا، و تسلیم گواهی آن به دادگاه صادرکنندهٔ دستور موقت'),
        ('custom', None, 'طبق تعیین دادگاه'),
    ]:
        pg.click('.tab.plus')
        pg.click('[data-action="step-next"]')
        assert not pg.locator('[data-rule="prosecutor-cassation"]').count()
        pg.click(f'[data-rule="{rule}"]')
        pg.click('[data-action="step-next"]')
        if origin:
            pg.click(f'[data-start="{origin}"]')
        pg.click('[data-action="step-next"]')
        check(f'{rule} {origin}', expected in pg.inner_text('.kv:has(.k:text-is("نوع مبدأ"))') if origin else expected in pg.inner_text('body'))
        if rule == 'custom':
            check('custom citation', 'مواد ۴۴۲ تا ۴۴۵' in pg.inner_text('body') and 'none' not in pg.inner_text('body'))

    desktop = b.new_page(timezone_id='Asia/Tehran', viewport={'width': 1440, 'height': 960})
    desktop.goto(BASE, wait_until='networkidle')
    check('home identity', desktop.inner_text('h1') == 'مُهلت‌یار' and 'جایگزین بررسی حقوقی نیست' in desktop.inner_text('body'))
    check('desktop layout', desktop.evaluate("""new Set([...document.querySelectorAll('.tile')].map(t => t.offsetLeft)).size === 4 &&
        document.querySelector('.tabbar').offsetWidth > 900 && document.documentElement.scrollWidth <= innerWidth"""))
    desktop.screenshot(path=f'{OUT}/desktop.png')
    # Synthetic local records, independent of the current date and the user's storage.
    desktop.clock.set_fixed_time("2027-01-02T09:00:00+03:30")
    desktop.evaluate("""async () => {
        const J = await import('./js/jalali.js');
        const { computeDeadline } = await import('./js/calc.js');
        const titles = ['تجدیدنظرخواهی', 'رفع نقص دادخواست', 'پرداخت دستمزد کارشناس',
                        'واخواهی', 'فرجام‌خواهی', 'اعاده دادرسی'];
        const saved = [0, 3, 8, 2, 7, -2].map((days, i) => {
            const ruleId = ['appeal', 'petition-defect', 'expert-fee', 'objection', 'cassation', 'retrial'][i];
            const startJdn = J.todayJdn() + days - [21, 11, 8, 21, 21, 21][i];
            const r = computeDeadline({ruleId, startJdn, residence: 'iran'}, {});
            return {id: 'demo' + i, ruleId: r.rule.id, ruleTitle: r.rule.title, title: titles[i],
                    startKey: J.keyFromJdn(startJdn), lastKey: J.keyFromJdn(r.lastJdn),
                    residence: 'iran', serviceType: 'real'};
        });
        localStorage.setItem('dadhesabPlus_v1', JSON.stringify({saved}));
    }""")
    desktop.reload(wait_until='networkidle')
    check('summary counts', desktop.locator('.metric strong').all_inner_texts() == ['۱', '۳', '۶', '۱'])
    desktop.screenshot(path=f'{OUT}/dashboard-desktop.png')
    for width in [1025, 1024, 768, 320, 390]:
        desktop.set_viewport_size({'width': width, 'height': 844})
        check(f'layout {width}', desktop.evaluate("""() => {
            const nav = document.querySelector('.tabbar');
            return document.documentElement.scrollWidth <= innerWidth &&
                getComputedStyle(nav).position === (innerWidth > 1024 ? 'static' : 'fixed');
        }"""))
    pg.clock.set_fixed_time("2027-01-02T09:00:00+03:30")
    sample = desktop.evaluate("localStorage.getItem('dadhesabPlus_v1')")
    pg.evaluate("sample => localStorage.setItem('dadhesabPlus_v1', sample)", sample)
    pg.reload(wait_until='networkidle')
    pg.screenshot(path=f'{OUT}/dashboard-mobile.png')
    calendar = pg.locator('#home-cal')
    calendar.evaluate("el => el.scrollIntoView({block: 'start'})")
    pg.screenshot(path=f'{OUT}/dashboard-calendar.png')
    check('deadline dots', calendar.locator('.marked').count() == 6)
    calendar.locator('[data-cal="next"]').click()
    check('month navigation', calendar.locator('.marked').count() == 0)
    calendar.locator('[data-cal="prev"]').click()
    calendar.locator('.marked.today').click()
    check('calendar day filter', pg.locator('.deadline').count() == 1)
    for key, count in [('today', 1), ('week', 3), ('past', 1), ('all', 6)]:
        pg.click('.tab[data-nav="home"]')
        pg.click(f'.metric[data-filter="{key}"]')
        check(f'filter {key}', pg.locator('.deadline').count() == count)
    check('urgency boundaries', [pg.locator(f'.deadline.{tone}').count()
          for tone in ['urgent', 'soon', 'later', 'past']] == [2, 2, 1, 1])

    b.close()

(OUT / 'e2e-results.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
print('errors:', res['errors'])
sys.exit(int(bool(res['errors']) or not all(c['ok'] for c in res['checks'])))
