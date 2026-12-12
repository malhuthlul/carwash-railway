import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Direction } from 'radix-ui';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import dayjs from 'dayjs';
import arLocale from 'dayjs/locale/ar';

// Arabic month and day names, but keep 0-9 digits so dates match the prices and phone numbers.
dayjs.locale({ ...arLocale, name: 'ar-latn', preparse: (x) => x, postformat: (x) => x }, null, true);

// English text is the key. Anything missing from the Arabic table falls back to English.
const AR = {
  // general
  'Sign in': 'تسجيل الدخول', 'Sign out': 'تسجيل الخروج', Back: 'رجوع', Clear: 'مسح', Save: 'حفظ', Saved: 'تم الحفظ',
  Edit: 'تعديل', Refresh: 'تحديث', Yes: 'نعم', No: 'لا', Name: 'الاسم', Phone: 'الجوال', Status: 'الحالة',
  Active: 'نشط', Disabled: 'معطّل', Time: 'الوقت', Total: 'الإجمالي', Subtotal: 'المجموع الفرعي', Revenue: 'الإيرادات',
  Sales: 'المبيعات', Customer: 'العميل', Customers: 'العملاء', Services: 'الخدمات', Service: 'الخدمة', Staff: 'الموظفون',
  Settings: 'الإعدادات', Dashboard: 'لوحة التحكم', Today: 'اليوم', Qty: 'الكمية', Payment: 'الدفع', Plate: 'اللوحة',
  Items: 'الخدمات', Cash: 'نقداً', Card: 'بطاقة', Free: 'مجاني', cash: 'نقداً', card: 'بطاقة', free: 'مجاني',
  Role: 'الدور', owner: 'مالك', cashier: 'كاشير', worker: 'عامل', Workers: 'العمال', Worker: 'العامل',
  'Something went wrong': 'حدث خطأ ما', Language: 'اللغة',

  // login
  "Who's working?": 'من يعمل الآن؟',

  // cashier
  Cashier: 'الكاشير', 'WhatsApp: test mode': 'واتساب: وضع التجربة',
  "Twilio isn't configured. Messages are logged, not sent.": 'Twilio غير مُعدّ. تُحفظ الرسائل في السجل ولا تُرسل.',
  'Checked in on WhatsApp': 'سجّلوا وصولهم عبر واتساب', 'Customer (optional)': 'العميل (اختياري)',
  Member: 'عضو', '{n} visits': '{n} زيارة', 'Use reward: {r}': 'استخدام المكافأة: {r}',
  'Customer agrees to WhatsApp updates': 'العميل موافق على رسائل واتساب',
  'New member. Their first stamp comes with this sale.': 'عضو جديد. يحصل على أول ختم مع هذه العملية.',
  'Name (optional)': 'الاسم (اختياري)', 'Plate number (optional)': 'رقم اللوحة (اختياري)',
  'Tap a service to add it': 'اضغط على خدمة لإضافتها', remove: 'إزالة',
  'Charge {amount}': 'تحصيل {amount}', 'Complete free wash': 'إتمام الغسلة المجانية',
  'Enter reward code': 'إدخال رمز المكافأة', Apply: 'تطبيق', 'Reward applied': 'تم تطبيق المكافأة',
  'This code was already used': 'هذا الرمز مستخدم من قبل', 'Sale #{id} · {amount}': 'عملية #{id} · {amount}',
  'Card complete. Reward code {code} was sent on WhatsApp.': 'اكتملت البطاقة. أُرسل رمز المكافأة {code} عبر واتساب.',
  'Card complete. Reward code {code}. Tell the customer.': 'اكتملت البطاقة. رمز المكافأة {code}. أخبر العميل.',
  'Stamps now {n}/{m}': 'الأختام الآن {n}/{m}', 'WhatsApp sent': 'تم إرسال واتساب',
  'WhatsApp logged (test mode)': 'تم حفظ رسالة واتساب (وضع التجربة)', 'No customer attached': 'لا يوجد عميل مرتبط',
  'Next customer': 'العميل التالي', "Today's sales": 'مبيعات اليوم', '{n} stamps': '{n} أختام',
  'Who washed it?': 'من قام بالغسيل؟', 'Choose who washed the car': 'اختر من قام بغسيل السيارة',
  'Stays selected for the next car.': 'يبقى الاختيار للسيارة التالية.',
  'No workers yet. Add them under Staff.': 'لا يوجد عمال بعد. أضفهم من صفحة الموظفين.',

  // owner layout
  'Open cashier': 'فتح الكاشير', 'Staff performance': 'أداء الموظفين', WhatsApp: 'واتساب',

  // date presets
  Yesterday: 'أمس', 'Last 7 days': 'آخر 7 أيام', 'Last 30 days': 'آخر 30 يوماً', 'This month': 'هذا الشهر', 'Last month': 'الشهر الماضي',

  // dashboard
  'Cars washed': 'السيارات المغسولة', 'Average ticket': 'متوسط الفاتورة', 'Rewards redeemed': 'المكافآت المستخدمة',
  '/ {n} issued': '/ {n} صادرة', 'New members': 'أعضاء جدد', 'Total members': 'إجمالي الأعضاء',
  'Sales with a loyalty member attached': 'المبيعات المرتبطة بعضو ولاء',
  'Higher is better: every member sale is a WhatsApp contact you own.': 'كلما زادت كان أفضل: كل عملية لعضو تعني رقم واتساب لديك.',
  'Revenue by day': 'الإيرادات حسب اليوم', 'Payment methods': 'طرق الدفع', Method: 'الطريقة', 'By cashier': 'حسب الكاشير',

  // performance
  Cars: 'السيارات', 'Revenue credited': 'الإيرادات المنسوبة', 'Days worked': 'أيام العمل', 'Cars / day': 'سيارات / يوم',
  'Avg per car': 'المتوسط لكل سيارة', 'Member cars': 'سيارات الأعضاء', 'Busiest hours': 'أوقات الذروة',
  'Top performer': 'الأفضل أداءً', 'No worker data for these dates': 'لا توجد بيانات للعمال في هذه الفترة',
  Commission: 'العمولة', 'Total commission': 'إجمالي العمولات', '{n} workers active': '{n} عمال نشطين',
  'Commission summary (one row per worker)': 'ملخص العمولات (سطر لكل عامل)', 'Detailed (one row per car)': 'تفصيلي (سطر لكل سيارة)',
  'Split between workers on the car': 'تُقسم بين العمال على السيارة', 'Each worker gets the full commission': 'كل عامل يحصل على العمولة كاملة',
  'When several workers wash one car, its revenue is split equally between them. Commission per car is set on each service.':
    'عند غسل سيارة بواسطة أكثر من عامل، تُقسم الإيرادات بينهم بالتساوي. عمولة كل سيارة تُحدد في كل خدمة.',
  'Worker commission per car (SAR)': 'عمولة العامل لكل سيارة (ر.س)', 'Paid to the worker(s) who washed the car.': 'تُدفع للعامل أو العمال الذين غسلوا السيارة.',
  'When 2 or more workers wash one car': 'عند غسل سيارة واحدة بواسطة عاملين أو أكثر', 'Split the commission between them': 'تقسيم العمولة بينهم',

  // sales page
  'Export CSV': 'تصدير CSV', '{n} sales · {amount}': '{n} عملية · {amount}', Void: 'إلغاء', voided: 'ملغاة', void: 'ملغاة',
  'Void this sale?': 'إلغاء هذه العملية؟',
  "It's removed from reports. Any stamp it earned is taken back, and a reward it used becomes usable again.":
    'ستُحذف من التقارير، ويُسحب الختم الذي حصل عليه العميل، وتعود المكافأة المستخدمة صالحة.',
  'Sale voided': 'تم إلغاء العملية', 'reward −{amount}': 'مكافأة −{amount}',

  // customers
  'Search phone or name': 'ابحث بالجوال أو الاسم', Stamps: 'الأختام', Visits: 'الزيارات', Spent: 'المصروف',
  'Last visit': 'آخر زيارة', 'opted in': 'مشترك', '{n} reward ready': '{n} مكافأة جاهزة',
  'Use this to fix mistakes, e.g. a wash where the cashier forgot the phone number.': 'لتصحيح الأخطاء، مثل غسلة نسي الكاشير إدخال رقم جوالها.',

  // services
  'Add service': 'إضافة خدمة', Menu: 'القائمة', Order: 'الترتيب', Arabic: 'بالعربية', Price: 'السعر', 'Earns stamp': 'يمنح ختماً',
  'On menu': 'في القائمة', Hidden: 'مخفية', 'Edit service': 'تعديل الخدمة', 'New service': 'خدمة جديدة',
  'Arabic name': 'الاسم بالعربية', 'Price (SAR)': 'السعر (ر.س)', 'Order on cashier screen': 'الترتيب على شاشة الكاشير',
  'Earns a loyalty stamp': 'يمنح ختم ولاء', 'Show on menu': 'إظهار في القائمة',

  // staff
  'Add staff': 'إضافة موظف', 'Edit staff': 'تعديل الموظف', 'New staff': 'موظف جديد',
  'Cashier (till only)': 'كاشير (نقطة البيع فقط)', 'Owner (till + dashboard)': 'مالك (نقطة البيع + لوحة التحكم)',
  'Worker (washer, no sign-in)': 'عامل (غسّال، بدون تسجيل دخول)',
  'New PIN (leave empty to keep)': 'رمز جديد (اتركه فارغاً للإبقاء)', PIN: 'الرمز السري', 'PIN required': 'الرمز السري مطلوب',
  '4–8 digits': '4 إلى 8 أرقام',

  // whatsapp log
  'WhatsApp log (latest 300)': 'سجل واتساب (آخر 300)', received: 'مستلمة', sent: 'مرسلة', failed: 'فشل', 'test mode': 'تجربة',
  Message: 'الرسالة',

  // settings
  'Business & loyalty': 'النشاط والولاء', 'Business name': 'اسم النشاط', 'Washes to earn a reward': 'عدد الغسلات للحصول على مكافأة',
  'e.g. 6 means the 7th visit can be free.': 'مثال: 6 تعني أن الزيارة السابعة مجانية.', 'Reward name': 'اسم المكافأة',
  'Reward value (SAR)': 'قيمة المكافأة (ر.س)',
  'The most a reward takes off a bill. Set it to your cheapest wash price.': 'أقصى خصم للمكافأة على الفاتورة. اجعلها سعر أرخص غسلة.',
  'WhatsApp check-in QR': 'رمز QR لتسجيل الوصول عبر واتساب', "Twilio isn't connected": 'Twilio غير متصل',
  'Messages are saved in the WhatsApp log but not sent. Add the Twilio variables in Railway to go live.':
    'تُحفظ الرسائل في سجل واتساب ولا تُرسل. أضف متغيرات Twilio في Railway للتشغيل الفعلي.',
  'Print this at the counter. Customers scan it, press send, and they show up on the cashier screen.':
    'اطبعه وضعه عند الكاشير. يمسحه العميل ويضغط إرسال، فيظهر على شاشة الكاشير.',
  'Download QR': 'تحميل الرمز', 'Set TWILIO_WHATSAPP_FROM to generate the QR code.': 'اضبط TWILIO_WHATSAPP_FROM لإنشاء الرمز.',
  'Settings saved': 'تم حفظ الإعدادات',

  // server errors
  'Wrong PIN': 'رمز سري خاطئ', 'Add at least one service': 'أضف خدمة واحدة على الأقل', 'Choose cash or card': 'اختر نقداً أو بطاقة',
  'Reward code not found': 'رمز المكافأة غير موجود', 'Reward code already used': 'رمز المكافأة مستخدم من قبل',
  'Code not found': 'الرمز غير موجود', 'This code belongs to a different customer': 'هذا الرمز يخص عميلاً آخر',
  'Unknown worker': 'عامل غير معروف', 'PIN must be 4–8 digits': 'الرمز السري يجب أن يكون من 4 إلى 8 أرقام',
  "You can't deactivate or demote yourself": 'لا يمكنك تعطيل حسابك أو تغيير دورك', 'Set a PIN so they can sign in': 'حدد رمزاً سرياً ليتمكن من الدخول',
  'Already voided': 'ملغاة مسبقاً',
  Cancel: 'إلغاء الأمر', 'Void sale': 'إلغاء العملية', Custom: 'مخصص', 'Copy link': 'نسخ الرابط', 'Link copied': 'تم نسخ الرابط',
  'Name and price are required': 'الاسم والسعر مطلوبان',
};

let current = 'en';
export const getLang = () => current;

export function translate(key, vars) {
  let s = (current === 'ar' && AR[key]) || key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}

const Ctx = createContext({ lang: 'en', setLang: () => {}, t: translate });
export const useI18n = () => useContext(Ctx);

function initialLang() {
  try {
    const saved = localStorage.getItem('lang');
    if (saved === 'ar' || saved === 'en') return saved;
  } catch { /* storage unavailable */ }
  return navigator.language?.startsWith('ar') ? 'ar' : 'en';
}

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => (current = initialLang()));

  const setLang = useCallback((l) => {
    current = l;
    try { localStorage.setItem('lang', l); } catch { /* ignore */ }
    setLangState(l);
  }, []);

  useEffect(() => {
    current = lang;
    dayjs.locale(lang === 'ar' ? 'ar-latn' : 'en');
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  current = lang;
  dayjs.locale(lang === 'ar' ? 'ar-latn' : 'en');

  const t = useCallback((k, v) => translate(k, v), [lang]); // eslint-disable-line
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  return (
    <Ctx.Provider value={{ lang, setLang, t, dir }}>
      <Direction.Provider dir={dir}>
        <TooltipProvider>
          {children}
          <Toaster position="top-center" richColors closeButton dir={dir} />
        </TooltipProvider>
      </Direction.Provider>
    </Ctx.Provider>
  );
}

/** Service name in the current language. */
export const svcName = (s) => (current === 'ar' && s?.name_ar) || s?.name;
