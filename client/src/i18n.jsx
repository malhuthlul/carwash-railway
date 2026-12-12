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
  Campaigns: 'الحملات', 'Quiet today? Send an offer': 'الحركة خفيفة اليوم؟ أرسل عرضاً',
  'Pick a starting point, adjust it, and send it on WhatsApp with its own image and code.': 'اختر نقطة بداية، عدّلها، وأرسلها عبر واتساب مع صورة ورمز خاص.',
  'Slow day': 'يوم هادئ', 'We miss you': 'اشتقنا لك', Weekend: 'نهاية الأسبوع', 'New campaign': 'حملة جديدة',
  'No campaigns yet. Start with one of the offers above.': 'لا توجد حملات بعد. ابدأ بأحد العروض أعلاه.',
  off: 'خصم', 'Not sent yet': 'لم تُرسل بعد', Open: 'فتح', Sent: 'أُرسلت', Used: 'استُخدمت', Response: 'الاستجابة',
  'Valid until {d}': 'ساري حتى {d}', 'Change end date': 'تغيير تاريخ الانتهاء', Draft: 'مسودة', Sending: 'جارٍ الإرسال', Ended: 'انتهت', Live: 'فعّالة',
  'Not seen in {n} days': 'لم يزورونا منذ {n} يوماً', 'Close to a reward': 'قريبون من المكافأة', 'All WhatsApp members': 'كل أعضاء واتساب',
  Campaign: 'حملة', 'This campaign was sent. You can still change its end date.': 'أُرسلت هذه الحملة. ما زال بإمكانك تغيير تاريخ انتهائها.',
  'Customers get it on WhatsApp with the image and code below.': 'يستلمها العملاء عبر واتساب مع الصورة والرمز أدناه.',
  'Campaign name': 'اسم الحملة', 'Only you see this.': 'يظهر لك فقط.', 'Slow day offer': 'عرض اليوم الهادئ',
  'Offer (Arabic)': 'العرض (عربي)', 'Offer (English)': 'العرض (إنجليزي)', 'Details (Arabic)': 'التفاصيل (عربي)', 'Details (English)': 'التفاصيل (إنجليزي)',
  Discount: 'الخصم', SAR: 'ر.س', 'Code at the till': 'الرمز عند الكاشير', 'Valid until': 'ساري حتى', 'Send to': 'أرسل إلى',
  "Customers I haven't seen lately": 'عملاء لم يزورونا مؤخراً', for: 'منذ', days: 'يوماً', 'customers will get this': 'عميل سيستلم العرض',
  'Only customers who joined on WhatsApp. Anyone who got an offer in the last {n} days is skipped.': 'فقط العملاء المشتركون عبر واتساب. يُستثنى من استلم عرضاً خلال آخر {n} أيام.',
  'Offers are WhatsApp marketing messages: Meta charges for each one and limits how many a person receives. Keep them occasional.': 'العروض رسائل تسويقية في واتساب: تتقاضى Meta رسوماً عن كل رسالة وتحدّ من عدد ما يصل للشخص. اجعلها متباعدة.',
  'Send now': 'أرسل الآن', 'Save end date': 'حفظ تاريخ الانتهاء', 'Save draft': 'حفظ كمسودة', Delete: 'حذف', Preview: 'معاينة',
  'Each customer gets it in their own language. The cashier types the code at the till.': 'كل عميل يستلمه بلغته، ويُدخل الكاشير الرمز عند الدفع.',
  'Send to {n} customers?': 'إرسال إلى {n} عميل؟', "This goes out right away and can't be undone. Each message is charged by WhatsApp.": 'سيُرسل فوراً ولا يمكن التراجع. كل رسالة لها رسوم من واتساب.',
  'Sending to {n} customers': 'جارٍ الإرسال إلى {n} عميل', 'Offer applied': 'تم تطبيق العرض', 'Reward or offer code': 'رمز مكافأة أو عرض',
  '6-digit reward codes, or an offer code like GLOW20.': 'رمز مكافأة من 6 أرقام، أو رمز عرض مثل GLOW20.',
  'Offer code not found or expired': 'رمز العرض غير موجود أو منتهي', 'This customer already used this offer': 'استخدم هذا العميل العرض من قبل',
  'Use either a reward or an offer, not both': 'استخدم مكافأة أو عرضاً، وليس الاثنين', 'That code is already used by another campaign': 'هذا الرمز مستخدم في حملة أخرى',
  'Code must be 3–16 letters or numbers': 'الرمز من 3 إلى 16 حرفاً أو رقماً', 'Give the campaign a name': 'اكتب اسماً للحملة', 'Write the offer headline': 'اكتب عنوان العرض',
  'Check the discount value': 'تحقق من قيمة الخصم', 'This campaign was already sent': 'أُرسلت هذه الحملة من قبل', 'Only drafts can be deleted': 'يمكن حذف المسودات فقط',
  'What customers get': 'ما يستلمه العملاء', 'Message log': 'سجل الرسائل',
  'Every automatic message, exactly as a customer receives it. Each customer gets their own language: the one they wrote to you in.': 'كل رسالة تلقائية كما يستلمها العميل تماماً. كل عميل يستلم بلغته: اللغة التي راسلك بها.',
  'Customer scans the QR code': 'العميل يمسح رمز QR', 'After paying': 'بعد الدفع', 'Card complete': 'اكتمال البطاقة',
  'Customer asks for their balance': 'العميل يسأل عن رصيده', 'Any other message': 'أي رسالة أخرى', 'Customer opts out': 'العميل يلغي الاشتراك',
  'Business name (Arabic)': 'اسم النشاط (عربي)', 'Reward name (Arabic)': 'اسم المكافأة (عربي)', 'Days between offers': 'الأيام بين العروض',
  'A customer who got an offer is skipped by other campaigns for this many days.': 'العميل الذي استلم عرضاً لا تصله حملات أخرى خلال هذه المدة.',
  Download: 'تحميل', 'Print both at the counter. Customers scan the one in their language, press send, and show up on the cashier screen.': 'اطبع الرمزين عند الكاشير. يمسح العميل الرمز بلغته ويضغط إرسال فيظهر على شاشة الكاشير.',
  Costs: 'التكاليف', 'WhatsApp spend': 'مصاريف واتساب', 'On track for this month': 'المتوقع لهذا الشهر', msgs: 'رسالة', '{n} free left': 'متبقٍ {n} مجاناً',
  'Offers (marketing)': 'العروض (تسويقية)', 'Campaign messages to customers outside the 24-hour window': 'رسائل الحملات لعملاء خارج نافذة 24 ساعة',
  'Stamp and reward updates (templates)': 'تحديثات الأختام والمكافآت (قوالب)', "Sent when the customer hasn't messaged in 24 hours": 'تُرسل إذا لم يراسلك العميل خلال 24 ساعة',
  'Replies inside the 24-hour window': 'الردود داخل نافذة 24 ساعة', 'First {n} each month are free': 'أول {n} شهرياً مجانية',
  'Twilio fee': 'رسوم Twilio', 'Every message in and out': 'كل رسالة واردة وصادرة', 'Rates used': 'الأسعار المستخدمة',
  "Meta's rates for Saudi numbers from 1 October 2026. Update them if Meta or Twilio change prices.": 'أسعار Meta للأرقام السعودية من 1 أكتوبر 2026. حدّثها إذا غيّرت Meta أو Twilio أسعارها.',
  'Marketing message': 'رسالة تسويقية', 'Utility message': 'رسالة خدمية', 'Reply after the free ones': 'الرد بعد المجانية', 'Free replies per month': 'الردود المجانية شهرياً',
  'Twilio fee per message': 'رسوم Twilio لكل رسالة', 'USD to SAR': 'الدولار إلى الريال', "Meta's rate card": 'جدول أسعار Meta', 'Rates saved': 'تم حفظ الأسعار',
  'Monthly cost planner': 'حاسبة التكلفة الشهرية', 'Change the numbers to see what WhatsApp would cost you in a month.': 'غيّر الأرقام لترى تكلفة واتساب عليك في الشهر.',
  'Cars per day': 'السيارات يومياً', 'Customers on WhatsApp': 'العملاء على واتساب', 'Of them, check in by QR': 'منهم يسجلون عبر QR', 'Offers per month': 'العروض شهرياً', 'People per offer': 'عدد المستلمين لكل عرض',
  'Assumes 30 days, one stamp message per member wash, and that customers who check in by QR get free-text replies inside the 24-hour window.': 'يفترض 30 يوماً، ورسالة ختم لكل غسلة عضو، وأن من يسجل عبر QR يستلم ردوداً نصية داخل نافذة 24 ساعة.',
  'About per month': 'تقريباً شهرياً', 'Per car washed': 'لكل سيارة', 'Loyalty only, without offers': 'الولاء فقط بدون عروض',
  '{n} member washes a month out of {m}.': '{n} غسلة لأعضاء شهرياً من أصل {m}.', 'More QR check-ins means cheaper messages.': 'كلما زاد التسجيل عبر QR قلت تكلفة الرسائل.',
  Cost: 'التكلفة', '{x}× return': 'عائد {x}×', 'Estimated cost': 'التكلفة التقديرية', 'Estimated cost to send': 'التكلفة التقديرية للإرسال',
  '{n} offer messages': '{n} رسالة عرض', '{n} customers messaged you today: cheaper': '{n} عملاء راسلوك اليوم: أرخص', '1 customer messaged you today: cheaper': 'عميل واحد راسلك اليوم: أرخص',
  'Pays for itself if {n} of {m} customers use it': 'يغطي تكلفته إذا استخدمه {n} من {m} عميل',
  'Meta also limits how many offers one person receives, so keep them occasional.': 'تحدّ Meta أيضاً من عدد العروض التي تصل للشخص، فاجعلها متباعدة.',
  Insights: 'التحليلات', 'All customers': 'كل العملاء', VIP: 'كبار العملاء', Regular: 'منتظم', New: 'جديد', 'At risk': 'معرّض للانقطاع', Lost: 'منقطع',
  'Not visited yet': 'لم يزرنا بعد', '4+ washes in the last 90 days': '4 غسلات أو أكثر خلال 90 يوماً', 'Comes back steadily': 'يعود بانتظام',
  'First visit in the last 30 days': 'أول زيارة خلال آخر 30 يوماً', 'Later than their usual gap': 'تأخر عن موعده المعتاد', 'No visit for 90+ days': 'لا زيارة منذ أكثر من 90 يوماً',
  'Joined on WhatsApp, never washed': 'اشترك عبر واتساب ولم يغسل بعد', '{p} of revenue': '{p} من الإيرادات', Offer: 'عرض',
  '{n} on WhatsApp': '{n} على واتساب', 'Repeat rate': 'نسبة العودة', 'came back at least once': 'عادوا مرة على الأقل', 'Back within 30 days': 'عادوا خلال 30 يوماً',
  'of new customers': 'من العملاء الجدد', 'Typical gap': 'المدة المعتادة', '{n} days': '{n} يوماً', 'between washes': 'بين الغسلات',
  'Average customer value': 'متوسط قيمة العميل', '{n} visits on average': 'بمعدل {n} زيارات', 'Due this week': 'متوقعون هذا الأسبوع', 'expected back': 'موعد عودتهم',
  '{a} of {b}': '{a} من {b}', 'New customers per week': 'عملاء جدد أسبوعياً', 'By first visit, last 12 weeks': 'حسب أول زيارة، آخر 12 أسبوعاً',
  'Week of {d}': 'أسبوع {d}', 'new customers': 'عملاء جدد', 'Do new customers come back?': 'هل يعود العملاء الجدد؟',
  'Of the customers who first came in each month, the share who returned in the following months': 'من العملاء الذين زارونا أول مرة في كل شهر، نسبة من عاد في الأشهر التالية',
  'First visit': 'أول زيارة', 'Month {n}': 'الشهر {n}', 'Ad conversion': 'تحويل الإعلانات',
  'Used the code = paid with the offer. Came back = visited while the offer ran, with or without the code.': 'استخدم الرمز = دفع بالعرض. عاد = زارنا خلال مدة العرض، بالرمز أو بدونه.',
  'No campaigns sent yet.': 'لم تُرسل أي حملات بعد.', 'Used the code': 'استخدم الرمز', 'Came back': 'عاد', Return: 'العائد',
  'Search phone, name or plate': 'ابحث بالجوال أو الاسم أو اللوحة', All: 'الكل', '{n} customers': '{n} عميل', Group: 'الفئة', 'Comes every': 'يزور كل',
  'Due back': 'موعد العودة', 'Avg bill': 'متوسط الفاتورة', 'Offers used': 'العروض المستخدمة', 'No customers match.': 'لا يوجد عملاء مطابقون.',
  '{n} days ago': 'قبل {n} يوماً', '{n} days late': 'متأخر {n} يوماً', 'Due now': 'موعده الآن', 'in {n} days': 'بعد {n} يوماً',
  'Customer since': 'عميل منذ', Favourite: 'المفضلة', 'Not on WhatsApp': 'غير مشترك في واتساب', 'Due back {d}': 'موعد عودته {d}', 'Stamp card': 'بطاقة الأختام',
  'Offers received': 'العروض المستلمة', 'Not used': 'لم يُستخدم', 'Visit history': 'سجل الزيارات', 'No visits yet.': 'لا زيارات بعد.', 'Group: {g}': 'فئة: {g}',
  'Customer not found': 'العميل غير موجود',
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
