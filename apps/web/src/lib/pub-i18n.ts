import type { Locale } from "@miandar/shared";

/**
 * Public-site UI strings (Phase 6). Content itself (campaigns, news,
 * reports, pages) comes from the CMS per-locale APIs with fa fallback;
 * these strings cover the fixed chrome: nav, buttons, forms, footer.
 */
export interface PublicMessages {
  siteNameDefault: string;
  taglineDefault: string;
  heroSloganDefault: string;
  navHome: string;
  navCampaigns: string;
  navNews: string;
  navReports: string;
  navAbout: string;
  navContact: string;
  donateCta: string;
  searchPlaceholder: string;
  searchButton: string;
  latestNews: string;
  viewAllNews: string;
  readMore: string;
  activeCampaigns: string;
  activeBadge: string;
  viewAllCampaigns: string;
  viewDetails: string;
  collected: string;
  target: string;
  remaining: string;
  percentCollected: string; // "{pct}٪"
  progressEndLine: string; // "{pct}٪ تا پایان {date}"
  menuOpen: string;
  heroPrev: string;
  heroNext: string;
  menuClose: string;
  endsAt: string;
  latestReports: string;
  viewReport: string;
  statCampaigns: string;
  statCollected: string;
  statReports: string;
  footerSlogan: string;
  footerRights: string;
  footerPrivacy: string;
  footerQuickLinks: string;
  campaignsTitle: string;
  allCategories: string;
  noCampaigns: string;
  newsTitle: string;
  noNews: string;
  reportsTitle: string;
  noReports: string;
  gallery: string;
  relatedCampaigns: string;
  seriesStages: string;
  publishedReports: string;
  currentStage: string;
  backToCampaigns: string;
  donateTitle: string;
  donateAmount: string;
  donateCustom: string;
  donateFirstName: string;
  donateLastName: string;
  donatePhone: string;
  donateSubmit: string;
  donatePendingNote: string;
  donateSuccessTitle: string;
  donateRefLabel: string;
  donateErrorGeneric: string;
  contactTitle: string;
  contactName: string;
  contactInfo: string;
  contactSubject: string;
  contactMessage: string;
  contactSubmit: string;
  contactSent: string;
  contactErrorGeneric: string;
  optional: string;
  notFoundTitle: string;
  notFoundBody: string;
  backHome: string;
  campaignNotFound: string;
}

const fa: PublicMessages = {
  siteNameDefault: "میان‌دار خدمت",
  taglineDefault: "همراه مهربانی، برای زندگی بهتر",
  heroSloganDefault: "با هم، برای مهربانی بیشتر",
  navHome: "صفحه اصلی",
  navCampaigns: "پویش‌ها",
  navNews: "اخبار",
  navReports: "گزارش‌ها",
  navAbout: "درباره ما",
  navContact: "ارتباط با ما",
  donateCta: "حمایت مالی",
  searchPlaceholder: "جستجو در پویش‌ها…",
  searchButton: "جستجو",
  latestNews: "آخرین خبرها",
  viewAllNews: "مشاهده همه اخبار",
  readMore: "مشاهده جزئیات",
  activeCampaigns: "پویش‌های فعال",
  activeBadge: "پویش فعال",
  viewAllCampaigns: "مشاهده همه پویش‌ها",
  viewDetails: "مشاهده جزئیات",
  collected: "جمع‌آوری‌شده",
  target: "هدف",
  remaining: "باقی‌مانده",
  percentCollected: "{pct}٪ جمع‌آوری شده",
  progressEndLine: "{pct}٪ تا پایان {date}",
  menuOpen: "باز کردن منو",
    heroPrev: "اسلاید قبلی",
    heroNext: "اسلاید بعدی",
  menuClose: "بستن منو",
  endsAt: "پایان پویش",
  latestReports: "گزارش‌های اخیر",
  viewReport: "مشاهده گزارش",
  statCampaigns: "پویش فعال",
  statCollected: "کمک‌های جمع‌آوری‌شده",
  statReports: "گزارش منتشرشده",
  footerSlogan: "با مهربانی، دنیایی روشن‌تر بسازیم…",
  footerRights: "تمامی حقوق محفوظ است.",
  footerPrivacy: "امنیت و حریم خصوصی",
  footerQuickLinks: "دسترسی سریع",
  campaignsTitle: "همه پویش‌ها",
  allCategories: "همه دسته‌ها",
  noCampaigns: "در حال حاضر پویشی برای نمایش نیست.",
  newsTitle: "اخبار",
  noNews: "خبری منتشر نشده است.",
  reportsTitle: "گزارش‌های عمومی",
  noReports: "گزارشی منتشر نشده است.",
  gallery: "تصاویر پویش",
  relatedCampaigns: "پویش‌های مرتبط",
  seriesStages: "مراحل این زنجیره",
  publishedReports: "گزارش منتشرشده",
  currentStage: "مرحله جاری",
  backToCampaigns: "بازگشت به پویش‌ها",
  donateTitle: "حمایت از این پویش",
  donateAmount: "مبلغ حمایت (ریال)",
  donateCustom: "مبلغ دلخواه",
  donateFirstName: "نام",
  donateLastName: "نام خانوادگی",
  donatePhone: "تلفن همراه (الزامی)",
  donateSubmit: "ثبت حمایت",
  donatePendingNote:
    "درخواست حمایت شما ثبت شد. درگاه پرداخت آنلاین در این نسخه فعال نیست؛ پس از راه‌اندازی درگاه، پرداخت از همین‌جا تکمیل می‌شود. تا آن زمان این مبلغ در جمع کمک‌های نمایش‌داده‌شده شمرده نمی‌شود.",
  donateSuccessTitle: "حمایت ثبت شد",
  donateRefLabel: "شناسه پیگیری",
  donateErrorGeneric: "ثبت حمایت انجام نشد. لطفاً ورودی‌ها را بررسی کنید.",
  contactTitle: "ارتباط با ما",
  contactName: "نام شما",
  contactInfo: "ایمیل یا تلفن تماس",
  contactSubject: "موضوع",
  contactMessage: "پیام شما",
  contactSubmit: "ارسال پیام",
  contactSent: "پیام شما ارسال شد. سپاس از تماس شما.",
  contactErrorGeneric: "ارسال پیام انجام نشد. لطفاً دوباره تلاش کنید.",
  optional: "اختیاری",
  notFoundTitle: "صفحه یافت نشد",
  notFoundBody: "این صفحه وجود ندارد یا منتشر نشده است.",
  backHome: "بازگشت به صفحه اصلی",
  campaignNotFound: "این پویش یافت نشد یا در حال حاضر منتشر نیست.",
};

const ar: PublicMessages = {
  siteNameDefault: "مياندار خدمة",
  taglineDefault: "رفيق اللطف، لحياة أفضل",
  heroSloganDefault: "معًا، لمزيد من اللطف",
  navHome: "الرئيسية",
  navCampaigns: "الحملات",
  navNews: "الأخبار",
  navReports: "التقارير",
  navAbout: "من نحن",
  navContact: "تواصل معنا",
  donateCta: "تبرّع",
  searchPlaceholder: "ابحث في الحملات…",
  searchButton: "بحث",
  latestNews: "آخر الأخبار",
  viewAllNews: "عرض كل الأخبار",
  readMore: "عرض التفاصيل",
  activeCampaigns: "الحملات النشطة",
  activeBadge: "حملة نشطة",
  viewAllCampaigns: "عرض كل الحملات",
  viewDetails: "عرض التفاصيل",
  collected: "تم جمع",
  target: "الهدف",
  remaining: "المتبقي",
  percentCollected: "تم جمع {pct}٪",
  progressEndLine: "{pct}٪ حتى {date}",
  menuOpen: "فتح القائمة",
    heroPrev: "الشريحة السابقة",
    heroNext: "الشريحة التالية",
  menuClose: "إغلاق القائمة",
  endsAt: "نهاية الحملة",
  latestReports: "أحدث التقارير",
  viewReport: "عرض التقرير",
  statCampaigns: "حملة نشطة",
  statCollected: "التبرعات المجموعة",
  statReports: "تقرير منشور",
  footerSlogan: "باللطف، نبني عالمًا أكثر إشراقًا…",
  footerRights: "جميع الحقوق محفوظة.",
  footerPrivacy: "الأمن والخصوصية",
  footerQuickLinks: "روابط سريعة",
  campaignsTitle: "كل الحملات",
  allCategories: "كل الفئات",
  noCampaigns: "لا توجد حملات للعرض حاليًا.",
  newsTitle: "الأخبار",
  noNews: "لا توجد أخبار منشورة.",
  reportsTitle: "التقارير العامة",
  noReports: "لا توجد تقارير منشورة.",
  gallery: "صور الحملة",
  relatedCampaigns: "حملات ذات صلة",
  seriesStages: "مراحل هذه السلسلة",
  publishedReports: "تقارير منشورة",
  currentStage: "المرحلة الحالية",
  backToCampaigns: "العودة إلى الحملات",
  donateTitle: "ادعم هذه الحملة",
  donateAmount: "مبلغ الدعم (ريال)",
  donateCustom: "مبلغ مخصص",
  donateFirstName: "الاسم الأول",
  donateLastName: "اسم العائلة",
  donatePhone: "رقم الجوال (إلزامي)",
  donateSubmit: "تأكيد الدعم",
  donatePendingNote:
    "تم تسجيل طلب دعمك. بوابة الدفع الإلكتروني غير مفعّلة في هذه النسخة؛ بعد إطلاقها سيتم إكمال الدفع من هنا. حتى ذلك الحين لن يُحتسب هذا المبلغ ضمن التبرعات المعروضة.",
  donateSuccessTitle: "تم تسجيل الدعم",
  donateRefLabel: "رقم المتابعة",
  donateErrorGeneric: "تعذّر تسجيل الدعم. يرجى التحقق من المدخلات.",
  contactTitle: "تواصل معنا",
  contactName: "اسمك",
  contactInfo: "البريد الإلكتروني أو الهاتف",
  contactSubject: "الموضوع",
  contactMessage: "رسالتك",
  contactSubmit: "إرسال الرسالة",
  contactSent: "تم إرسال رسالتك. شكرًا لتواصلك معنا.",
  contactErrorGeneric: "تعذّر إرسال الرسالة. يرجى المحاولة مرة أخرى.",
  optional: "اختياري",
  notFoundTitle: "الصفحة غير موجودة",
  notFoundBody: "هذه الصفحة غير موجودة أو غير منشورة.",
  backHome: "العودة إلى الرئيسية",
  campaignNotFound: "هذه الحملة غير موجودة أو غير منشورة حاليًا.",
};

const en: PublicMessages = {
  siteNameDefault: "Miandar Khedmat",
  taglineDefault: "Kindness, for a better life",
  heroSloganDefault: "Together, for more kindness",
  navHome: "Home",
  navCampaigns: "Campaigns",
  navNews: "News",
  navReports: "Reports",
  navAbout: "About us",
  navContact: "Contact us",
  donateCta: "Donate",
  searchPlaceholder: "Search campaigns…",
  searchButton: "Search",
  latestNews: "Latest news",
  viewAllNews: "View all news",
  readMore: "Read details",
  activeCampaigns: "Active campaigns",
  activeBadge: "Active campaign",
  viewAllCampaigns: "View all campaigns",
  viewDetails: "View details",
  collected: "Collected",
  target: "Goal",
  remaining: "Remaining",
  percentCollected: "{pct}% collected",
  progressEndLine: "{pct}% collected · ends {date}",
  menuOpen: "Open menu",
    heroPrev: "Previous slide",
    heroNext: "Next slide",
  menuClose: "Close menu",
  endsAt: "Campaign ends",
  latestReports: "Latest reports",
  viewReport: "View report",
  statCampaigns: "Active campaigns",
  statCollected: "Collected donations",
  statReports: "Published reports",
  footerSlogan: "With kindness, we build a brighter world…",
  footerRights: "All rights reserved.",
  footerPrivacy: "Security & privacy",
  footerQuickLinks: "Quick links",
  campaignsTitle: "All campaigns",
  allCategories: "All categories",
  noCampaigns: "No campaigns to show right now.",
  newsTitle: "News",
  noNews: "No news published yet.",
  reportsTitle: "Public reports",
  noReports: "No reports published yet.",
  gallery: "Campaign gallery",
  relatedCampaigns: "Related campaigns",
  seriesStages: "Stages of this series",
  publishedReports: "Published reports",
  currentStage: "Current stage",
  backToCampaigns: "Back to campaigns",
  donateTitle: "Support this campaign",
  donateAmount: "Amount (Rial)",
  donateCustom: "Custom amount",
  donateFirstName: "First name",
  donateLastName: "Last name",
  donatePhone: "Mobile phone (required)",
  donateSubmit: "Register support",
  donatePendingNote:
    "Your support request has been recorded. The online payment gateway is not active in this release; once launched, payment will be completed right here. Until then this amount is not counted in the displayed donation totals.",
  donateSuccessTitle: "Support recorded",
  donateRefLabel: "Tracking ID",
  donateErrorGeneric: "Could not record your support. Please check the input.",
  contactTitle: "Contact us",
  contactName: "Your name",
  contactInfo: "Email or phone",
  contactSubject: "Subject",
  contactMessage: "Your message",
  contactSubmit: "Send message",
  contactSent: "Your message was sent. Thank you for contacting us.",
  contactErrorGeneric: "Could not send the message. Please try again.",
  optional: "Optional",
  notFoundTitle: "Page not found",
  notFoundBody: "This page does not exist or is not published.",
  backHome: "Back to home",
  campaignNotFound: "This campaign was not found or is not currently published.",
};

export const PUBLIC_MESSAGES: Record<Locale, PublicMessages> = { fa, ar, en };

export function pubMessages(locale: Locale): PublicMessages {
  return PUBLIC_MESSAGES[locale];
}
