// Official public holidays of Iran (Fridays are handled separately and are always holidays).
// lunar: true marks holidays whose date depends on the lunar calendar (moon sighting can shift them by ±1 day).
// status: 'official' = from the official calendar of the University of Tehran Geophysics Institute (Calendar Center).
//         'estimate' = marked as an estimate (not yet confirmed by moon sighting) in the published list.
export const HOLIDAY_SOURCES = {
  1405: {
    status: 'official',
    title: 'تعطیلات رسمی سال ۱۴۰۵ — مرکز تقویم مؤسسه ژئوفیزیک دانشگاه تهران',
    url: 'https://calendar.ut.ac.ir/documents/2139738/7092644/Holiday-1405.pdf/2d0fc5b3-4a8a-67e4-041a-a883b162ab8e?t=1761990093314',
    cross: 'https://www.persian-calendar.com/holidays/1405',
  },
  1406: {
    status: 'official',
    title: 'تقویم رسمی سال ۱۴۰۶ هجری شمسی (نسخه نهایی) — مرکز تقویم مؤسسه ژئوفیزیک دانشگاه تهران',
    url: 'https://www.avazehgostar.com/file/pdf/calendar_1406',
    cross: 'https://www.persian-calendar.com/holidays/1406',
  },
};

const rows = [
  // ---- 1405 ----
  ['1405-01-01', 'عید سعید فطر و آغاز نوروز', true],
  ['1405-01-02', 'تعطیل به مناسبت عید فطر و عید نوروز', true],
  ['1405-01-03', 'عید نوروز', false],
  ['1405-01-04', 'عید نوروز', false],
  ['1405-01-12', 'روز جمهوری اسلامی ایران', false],
  ['1405-01-13', 'روز طبیعت', false],
  ['1405-01-25', 'شهادت امام جعفر صادق (ع)', true],
  ['1405-03-06', 'عید سعید قربان', true],
  ['1405-03-14', 'عید سعید غدیر خم و رحلت امام خمینی (ره)', true],
  ['1405-03-15', 'قیام ۱۵ خرداد', false],
  ['1405-04-03', 'تاسوعای حسینی', true],
  ['1405-04-04', 'عاشورای حسینی', true],
  ['1405-05-13', 'اربعین حسینی', true],
  ['1405-05-21', 'رحلت رسول اکرم (ص) و شهادت امام حسن مجتبی (ع)', true],
  ['1405-05-22', 'شهادت امام رضا (ع)', true],
  ['1405-05-30', 'شهادت امام حسن عسکری (ع)', true],
  ['1405-06-08', 'میلاد رسول اکرم (ص) و امام جعفر صادق (ع)', true],
  ['1405-08-22', 'شهادت حضرت فاطمه زهرا (س)', true],
  ['1405-10-02', 'ولادت امام علی (ع)', true],
  ['1405-10-16', 'مبعث رسول اکرم (ص)', true],
  ['1405-11-04', 'ولادت حضرت قائم (عج)', true],
  ['1405-11-22', 'پیروزی انقلاب اسلامی', false],
  ['1405-12-09', 'شهادت امام علی (ع)', true],
  ['1405-12-19', 'عید سعید فطر', true],
  ['1405-12-20', 'تعطیل به مناسبت عید سعید فطر', true],
  ['1405-12-29', 'روز ملی شدن صنعت نفت', false],
  // ---- 1406 ----
  ['1406-01-01', 'آغاز نوروز', false],
  ['1406-01-02', 'عید نوروز', false],
  ['1406-01-03', 'عید نوروز', false],
  ['1406-01-04', 'عید نوروز', false],
  ['1406-01-12', 'روز جمهوری اسلامی ایران', false],
  ['1406-01-13', 'روز طبیعت', false],
  ['1406-01-14', 'شهادت امام جعفر صادق (ع)', true],
  ['1406-02-27', 'عید سعید قربان', true],
  ['1406-03-04', 'عید سعید غدیر خم', true],
  ['1406-03-14', 'رحلت امام خمینی (ره)', false],
  ['1406-03-15', 'قیام ۱۵ خرداد', false],
  ['1406-03-24', 'تاسوعای حسینی', true],
  ['1406-03-25', 'عاشورای حسینی', true],
  ['1406-05-03', 'اربعین حسینی', true],
  ['1406-05-11', 'رحلت رسول اکرم (ص) و شهادت امام حسن مجتبی (ع)', true],
  ['1406-05-12', 'شهادت امام رضا (ع)', true],
  ['1406-05-20', 'شهادت امام حسن عسکری (ع)', true],
  ['1406-05-29', 'میلاد رسول اکرم (ص) و امام جعفر صادق (ع)', true],
  ['1406-08-11', 'شهادت حضرت فاطمه زهرا (س)', true],
  ['1406-09-21', 'ولادت امام علی (ع)', true],
  ['1406-10-05', 'مبعث رسول اکرم (ص)', true],
  ['1406-10-23', 'ولادت حضرت قائم (عج)', true],
  ['1406-11-22', 'پیروزی انقلاب اسلامی', false],
  ['1406-11-28', 'شهادت امام علی (ع)', true],
  ['1406-12-08', 'عید سعید فطر', true, 'estimate'],
  ['1406-12-09', 'تعطیل به مناسبت عید سعید فطر', true, 'estimate'],
  ['1406-12-29', 'روز ملی شدن صنعت نفت', false],
];

export const HOLIDAYS = rows.map(([date, title, lunar, status]) => ({
  date, title, lunar, status: status || 'official',
}));
export const COVERED_YEARS = [1405, 1406];
const byDate = new Map(HOLIDAYS.map((h) => [h.date, h]));
export const getHoliday = (key) => byDate.get(key) || null;
export const isCoveredYear = (jy) => COVERED_YEARS.includes(jy);
