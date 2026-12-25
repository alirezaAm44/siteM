# گزارش ممیزی امنیتی — پروژه وب‌سایت خیریه «میاندار»

| | |
|---|---|
| تاریخ ممیزی | ۲۵ دسامبر ۲۰۲۶ |
| مخزن / شاخه | `alirezaAm44/siteM` / `arena/1380d768-sitem` |
| کد مورد بررسی | کامیت `633328b` (وضعیت درخت در زمان ممیزی؛ کامیت اسکرین‌شات `1da6fc9` تغییری در کد ایجاد نمی‌کند) |
| محیط تست عملی | محیط آزمایشی محلی: API دمو روی `127.0.0.1:4100` (دیتابیس موقت PGlite در پروسس دمو) + وب production روی `127.0.0.1:3000` |
| روش | بازبینی کد واقعی + ۵۲ بررسی عملی زنده (اسکریپت خودکار، فقط داده دمو) + `npm audit` کامل |
| محدودیت محیط | این سندباکس Docker، PostgreSQL نیتیو و nginx ندارد؛ هرجا تست runtime ممکن نبود صریحاً `NOT TESTED` اعلام شده و «موفق» فرض نشده است |
| داده‌برداری | هیچ داده واقعی کاربری لمس نشد؛ تست‌ها فقط روی دیتای دمو انجام شد (۲ کاربر آزمایشی، ۱ پویش پیش‌نویس، ۱ هزینه، ۱ خبر، چند آپلود آزمایشی ساخته و در محیط دمو رها شدند) |

## خلاصه اجرایی

کد پروژه از نظر امنیت کاربردی در سطح بالایی است: احراز هویت با Argon2id و throttle واقعی، مجوز deny-by-default، CSRF اجباری، محافظت maker-checker مالی، پاک‌سازی XSS هنگام نوشتن و آپلود امن — هم در کد تأیید شدند و هم زنده تست شدند. **هیچ آسیب‌پذیری Critical یا High قابل‌بهره‌برداری در مسیرهای تست‌شده پیدا نشد.** موارد پیدا‌شده: یک Medium (وابستگی شناخته‌شده در درخت production با قابلیت وصول محدود)، چند Low (پاسخ ۵۰۰ روی ورودی بدشکل مدیا، اختلاف زمانی ورود، نبود rate-limit در لایه API، اتکا به nginx برای CSP، شکاف‌های جزئی redaction لاگ) و پوشش Runtime ناتمام برای Docker/nginx/TLS/بکاپ (در این محیط کلا قابل تست نبودند).

**حکم نهایی: B — فقط استقرار آزمایشی (Staging)؛ قبل از انتشار عمومی نیازمند تکمیل اجرا و اصلاح موارد زیر.**

---

## آزمون ۱: احراز هویت و ورود

| عنوان تست | وضعیت | شدت ریسک | شواهد | فایل یا مسیر مرتبط | توضیحات |
|---|---|---|---|---|---|
| دور زدن ورود بدون نشست معتبر | PASS | Informational | درخواست بدون کوکی و با کوکی جعلی به هر سه API مدیریتی `401 UNAUTHENTICATED` برگرداند | `apps/api/src/identity/guards.ts` | تست زنده |
| یکسانی پیام خطای ورود (ضد شمارش کاربر) | PASS | Informational | هر دو مسیر (کاربر ناشناخته/رمز اشتباه) پیام یکسان `Invalid email or password.` می‌دهند | `apps/api/src/identity/auth.service.ts:150` | پیام یکسان است؛ اما زمان پاسخ فرق دارد (ردیف بعد) |
| شمارش کاربران با اختلاف زمانی (Timing) | **FAIL** | **Low** | اندازه‌گیری زنده: کاربر ناشناخته ۴ms در برابر رمز اشتباه ۳۶ms (نسبت ۰٫۱۲)؛ در کد هم کاربر ناشناخته قبل از verify رد می‌شود و verify ساختگی اجرا نمی‌شود | `apps/api/src/identity/auth.service.ts:153-154` | یافته F-02؛ یک نمونه اندازه‌گیری + تأیید کد |
| مدیریت نشست و ابطال با خروج | PASS | Informational | بعد از `POST /auth/logout`، همان کوکی قبلی `401` گرفت | `apps/api/src/identity/auth.routes.ts:159` | ابطال سمت سرور واقعی است |
| انقضای نشست (مطلق ۱۲h / بیکاری ۸h) | PARTIAL | Low | در کد: `SESSION_ABSOLUTE_TTL_MS=12h`، `SESSION_IDLE_TTL_MS=8h` و چک انقضا هنگام resolve؛ انقضای واقعی در runtime تست نشد | `apps/api/src/identity/auth.service.ts:37-38,97-98` | کد تأیید شد؛ تست زمانی اجرا نشد |
| مقاومت در برابر Brute Force (تک IP) | PASS | Informational | روی کاربر آزمایشی دورریختنی: ۴ تلاش اشتباه `401`، تلاش پنجم و رمز درستِ حین قفل `429 RATE_LIMITED` | `apps/api/src/identity/throttle.ts:18-20` (۵ تلاش/۱۵ دقیقه → قفل ۱۵ دقیقه) | تست کنترل‌شده روی کاربر دمو؛ قفل روی همان حساب اعمال شد |

## آزمون ۲: کنترل دسترسی و مجوزها

| عنوان تست | وضعیت | شدت ریسک | شواهد | فایل یا مسیر مرتبط | توضیحات |
|---|---|---|---|---|---|
| دسترسی کاربر عادی به APIهای مدیریتی | PASS | Informational | کاربر بدون مجوز: `GET /admin/users` → `403 Missing permission: users:read`؛ ثبت کمک دستی → `404` ماسک‌شده؛ لیست‌های اسکوپ‌دار خالی برگشتند (بدون نشت داده) | `apps/api/src/permissions/engine.ts`، `apps/api/src/finance/finance.routes.ts` | تست زنده با کاربر معمولی تازه‌ساخته |
| تفکیک نقش‌ها (two-step authz) | PASS | Informational | پویش پیش‌نویس: برای عموم `404`؛ برای کاربر بدون مجوز خواندن در پنل هم `404` (سطح «قابل خواندن ولی غیرمجاز» `403` می‌گیرد طبق کد) | `apps/api/src/campaigns/campaigns.routes.ts:80-98` | الگوی 403/404 بدون اوراکل وجودی در کد و زنده تأیید شد |
| IDOR روی پروفایل سایر کاربران | PASS | Informational | `GET /admin/users/{id root}` با کاربر معمولی → `403` | `apps/api/src/identity/users.routes.ts` | تست زنده |
| IDOR روی منابع محتوایی و مدیا | PASS | Informational | مدیای خصوصی بدون احراز → `404`؛ پویش منتشرنشده → `404` | `apps/api/src/media/media.routes.ts`، `campaigns.routes.ts` | تست زنده (به‌جز شناسه بدشکل مدیا: ردیف آزمون ۵) |

## آزمون ۳: امنیت API

| عنوان تست | وضعیت | شدت ریسک | شواهد | فایل یا مسیر مرتبط | توضیحات |
|---|---|---|---|---|---|
| Endpointهای حساس بدون احراز هویت | PASS | Informational | همه مسیرهای `/api/v1/admin/*` بدون کوکی `401` | `apps/api/src/identity/guards.ts` | تست زنده |
| اعتبارسنجی ورودی‌ها | PASS | Informational | اسکیمای JSON برای بدنه ورود (`additionalProperties:false`، فرمت ایمیل)؛ پروب تزریق در جست‌وجو بی‌اثر (آزمون ۴) | `apps/api/src/identity/auth.routes.ts:93-99` و روت‌های مشابه | تست زنده + بازبینی الگو |
| اعتبارسنجی پارامترهای مسیر | **FAIL** | **Low** | `GET /public/media/abc/card` → `500`؛ شناسه traversal هم `500`؛ درحالی‌که UUID معتبرِ ناموجود درست `404` می‌دهد | `apps/api/src/media/media.routes.ts` | یافته F-01؛ نشت داده مشاهده نشد، خطای مدیریت‌نشده است |
| Mass-assignment / داده غیرمجاز | PARTIAL | Low | در روت‌های بررسی‌شده بدنه‌ها با `additionalProperties:false` و تبدیل‌های zod قفل‌اند؛ پروب runtime برای همه اندپوینت‌ها به‌صورت نظام‌مند اجرا نشد | `apps/api/src/identity/auth.routes.ts`، `finance.routes.ts` | پوشش ناقص — ادعای کامل نمی‌شود |
| افشای اطلاعات حساس در پاسخ | PASS | Informational | پاکت خطای یکدست؛ هیچ stack/SQL در پاسخ‌های ۴۰۰/۴۰۴/۵۰۰ دیده نشد؛ health فقط `status/db:ok` می‌دهد | `apps/api/src/lib/errors.ts:50-89`، `apps/api/src/health/routes.ts` | تست زنده |
| Rate Limiting در لایه API | **FAIL** | **Low** | ۲۰ تلاش ورود پیاپی با ایمیل‌های متفاوت: هر ۲۰ تا `401` و صفر `429`؛ در کد هم هیچ `@fastify/rate-limit` وجود ندارد | نبود پکیج در `apps/api/package.json`؛ `apps/api/src/server.ts` | یافته F-03؛ در production لایه nginx (۱۰r/m برای auth) جبران می‌کند؛ throttle داخلی کلیدش email+IP است (چرخش IP قفل حساب را دور می‌زند) |

## آزمون ۴: امنیت دیتابیس

| عنوان تست | وضعیت | شدت ریسک | شواهد | فایل یا مسیر مرتبط | توضیحات |
|---|---|---|---|---|---|
| SQL Injection | PASS | Informational | سه payload کلاسیک (`OR 1=1`، `DROP TABLE`، `UNION SELECT`) در جست‌وجوی عمومی: هر سه `200` با نتیجه خالی؛ health بعد از آن سالم (جدول دست‌نخورده)؛ ایمیل tautology در ورود `400` | `apps/api/src/campaigns/campaigns.routes.ts` (جست‌وجوی ILIKE پارامتریک) | تست زنده غیرمخرب |
| استفاده امن از ORM | PASS | Informational | همه Queryها با Drizzle پارامتریک‌اند؛ قطعه‌های `sql\`\`` فقط روی ستون‌های اسکیما/چک‌کانسترینت‌اند؛ هیچ `sql.raw` یا الحاق رشته‌ای کاربر یافت نشد | `apps/api/src/**` (grep کامل) | بازبینی استاتیک کامل |
| حداقل دسترسی کاربر دیتابیس | PARTIAL | Informational | فقط یک حساب (مالک دیتابیس) برای migrate و runtime استفاده می‌شود؛ تفکیک نقش migrator/runtime وجود ندارد | `docker-compose.yml`، `apps/api/src/config/env.ts` | یافته اطلاعاتی F-08؛ در مقیاس فعلی پذیرفتنی |
| عدم دسترسی مستقیم از اینترنت | PARTIAL | Low | در `docker-compose.prod.yml` پورت‌های db/redis با `!override []` حذف شده‌اند و redis/db فقط شبکه داخلی‌اند؛ اجرای واقعی Docker در سندباکس ممکن نبود | `docker-compose.prod.yml:23,28` | کانفیگ استاتیک قوی؛ runtime تست نشد |
| ذخیره امن اطلاعات حساس | PASS | Informational | پسورد Argon2id (۱۹MiB، t=2 طبق OWASP)؛ توکن نشست و ریست فقط به‌صورت hash ‏SHA-256 در DB؛ سکرت TOTP با AES-256-GCM | `apps/api/src/db/seed.ts:16-21`، `auth.service.ts:72,348`، `identity/totp.ts:108` | بازبینی کد |

## آزمون ۵: امنیت آپلود فایل

| عنوان تست | وضعیت | شدت ریسک | شواهد | فایل یا مسیر مرتبط | توضیحات |
|---|---|---|---|---|---|
| آپلود فایل اجرایی/HTML | PASS | Informational | فایل HTML با نام `.html` → `400 Unsupported file type` | `apps/api/src/media/media.service.ts` | تست زنده |
| اعتبارسنجی MIME و Magic Bytes | PASS | Informational | متن ساده با نام `evil.png` → `400`؛ تشخیص نوع از روی بایت‌های فایل است نه نام/پسوند | `apps/api/src/media/media.service.ts:16,47` | تست زنده + کد |
| محدودیت حجم (۱۰MB) | PARTIAL | Low | در کد `MAX_UPLOAD_BYTES = 10MB` و در nginx `client_max_body_size 10m`؛ آپلود runtime بالای سقف اجرا نشد | `media.service.ts:19`، `nginx/prod.conf:33` | پوشش حجم در runtime تست نشد |
| Path Traversal | **FAIL** | **Low** | شناسه traversal در مسیر مدیا → `500` (نه فایل، نه نشت)؛ مسیر ذخیره با UUID ساخته می‌شود ولی پارامتر ورودی قبل از کوئری اعتبارسنجی نمی‌شود | `apps/api/src/media/media.routes.ts` | یافته F-01؛ اثر مشاهده‌شده فقط خطای ۵۰۰ است |
| دسترسی به اسناد خصوصی | PASS | Informational | مدیای private بدون احراز → `404 Media not found` | `apps/api/src/media/media.routes.ts:117-127` | تست زنده |
| اجرای فایل آپلودشده | PASS | Informational | آپلود polyglot (PNG+script) رد شد و ذخیره نشد؛ فایل‌های معتبر با پردازش sharp و MIME تصویری سرو می‌شوند و `X-Content-Type-Options: nosniff` فعال است | `media.service.ts`، `server.ts:72-75` | مسیر ردشدن تست شد؛ خودِ خطای ۵۰۰ در F-01 آمده |

## آزمون ۶: امنیت Session، Cookie و CSRF

| عنوان تست | وضعیت | شدت ریسک | شواهد | فایل یا مسیر مرتبط | توضیحات |
|---|---|---|---|---|---|
| HttpOnly / Secure / SameSite | PARTIAL | Low | زنده: `mk_session` با `HttpOnly` و `SameSite=Lax` و `Path=/` صادر شد؛ `Secure` در محیط lab خاموش است ولی `docker-compose.prod.yml` آن را `true` اجباری می‌کند؛ runtime روی TLS تست نشد | `apps/api/src/identity/auth.routes.ts:37-52`، `docker-compose.prod.yml:35` | کوکی CSRF عمداً HttpOnly نیست (الگوی double-submit) |
| CSRF | PASS | Informational | ساخت پویش با بدنه معتبر: بدون توکن `403`، با توکن اشتباه `403`، با توکن درست `201` | `apps/api/src/identity/guards.ts:56-67` | تست زنده کامل |
| Session Fixation | PASS | Informational | لاگین با کوکی ثابت جعلی: نشست جدید کاملاً متفاوت صادر شد | `apps/api/src/identity/auth.service.ts:65-78` | تست زنده |
| خروج کاربر | PASS | Informational | بعد از خروج، کوکی قبلی `401` گرفت | `auth.routes.ts:159` | تست زنده (همان آزمون ۱) |
| اعتبارسنجی توکن‌ها (ریست/MFA) | PARTIAL | Low | در کد: هش SHA-256 ذخیره می‌شود، ریست ۳۰ دقیقه و یکبارمصرف (`usedAt`)، چالش MFA امضاشده با انقضا؛ فلو کامل runtime (دریافت ایمیل و ریست) تست نشد چون mailer در lab پیکربندی نشده و استخراج توکن از لاگ طبق قوانین ممیزی ممنوع بود | `auth.service.ts:348-367`، `totp.ts` | کد قوی؛ انتها‌به‌انتها بازنشده |

## آزمون ۷: امنیت Frontend و حملات تزریق

| عنوان تست | وضعیت | شدت ریسک | شواهد | فایل یا مسیر مرتبط | توضیحات |
|---|---|---|---|---|---|
| XSS ذخیره‌شده | PASS | Informational | خبر آزمایشی با `script`، `onerror`، `iframe javascript:` و لینک `javascript:` ساخته و منتشر شد: در API عمومی و در صفحه وب هیچ‌کدام باقی نماندند | `apps/api/src/lib/sanitize.ts:1-40` (allow-list هنگام نوشتن) | تست زنده کامل |
| XSS بازتابی | PASS | Informational | `?q=<script>alert(9)</script>` در صفحه جست‌وجو: خام بازتاب نیافت (escape شد) | `apps/web/src/app/[locale]/campaigns/page.tsx` | تست زنده |
| DOM-based XSS | PASS | Informational | هیچ sink از نوع `innerHTML`/`eval`/`document.write` در سورس وب نیست؛ تنها `dangerouslySetInnerHTML` روی ۴ فیلد CMS است که هنگام نوشتن sanitize شده‌اند | grep در `apps/web/src` | بازبینی استاتیک (اجرای مرورگری sinkها به‌صورت مجزا انجام نشد) |
| CSP | PARTIAL | Low | nginx پروداکشن CSP کامل دارد (`script-src 'self' 'unsafe-inline'` — ضعف پذیرفته‌شده مستند)؛ اما اگر وب/standalone مستقیم در معرض اینترنت باشد CSP ندارد (تست زنده هدرها: وب مستقیم CSP نداشت؛ در `next.config.ts:14-15` عمداً به nginx واگذار شده) | `nginx/prod.conf:43`، `apps/web/next.config.ts:14-18` | یافته F-04؛ توپولوژی پروداکشن (فقط nginx منتشر) جبران می‌کند |
| نشت سکرت در باندل JS | PASS | Informational | هیچ `NEXT_PUBLIC_*` در سورس نیست؛ grep روی بیلد تولیدی (`.next/static`) برای `SESSION_SECRET` و رمز دمو خالی بود | `apps/web/src`، `apps/web/.next/static` | اسکن استاتیک بیلد |

## آزمون ۸: امنیت زیرساخت و Docker

| عنوان تست | وضعیت | شدت ریسک | شواهد | فایل یا مسیر مرتبط | توضیحات |
|---|---|---|---|---|---|
| سخت‌سازی Docker/Compose | PARTIAL | Low | استاتیک: هر دو ایمیج `USER node`، مرحله production با `npm prune --omit=dev`، در compose پروداکشن `read_only`، `cap_drop: [ALL]`، `no-new-privileges`، سقف CPU/RAM؛ اما `docker build/up` در سندباکس قابل اجرا نبود | `apps/api/Dockerfile:40`، `apps/web/Dockerfile:40`، `docker-compose.prod.yml:25-69` | runtime کاملاً تست‌نشده |
| پورت‌های باز | PARTIAL | Low | استاتیک: در پروداکشن فقط nginx (۸۰/۴۴۳) منتشر می‌شود؛ پورت‌های db/redis با `!override []` حذف‌اند؛ اسکن پورت زنده روی هاست واقعی انجام نشد (هاستی در کار نبود) | `docker-compose.prod.yml:23,28,62` | runtime تست نشد |
| تنظیمات Nginx | PARTIAL | Informational | استاتیک: TLS 1.2/1.3، HSTS با preload، CSP، rate-limit لبه (auth ‏۱۰r/m، api ‏۱۲۰r/m)، سقف بدنه ۱۰m؛ هدرها در سطح سرورند و locationها override ندارند (inheritance سالم)؛ `server_tokens` تنظیم نشده (یافته اطلاعاتی F-05)؛ `nginx -t` و رفتار runtime تست نشد | `nginx/prod.conf:10-43,52-72` | کانفیگ بازبینی شد، اجرا نشد |
| TLS و HTTPS | **NOT TESTED** | — | صدور گواهی، handshake واقعی و ریدایرکت اجباری روی هاست واقعی در این محیط ممکن نبود | `nginx/prod.conf`، `docs/DEPLOYMENT.md §9` | صریحاً تست‌نشده؛ کانفیگ استاتیک سالم است |
| سکرت‌ها و متغیرهای محیطی | PASS | Informational | اعتبارسنجی fail-fast (مثلاً `SESSION_SECRET` حداقل ۳۲ کاراکتر)؛ `.env` در گیت نیست؛ نمونه فقط placeholder دارد؛ جست‌وجوی کلید خصوصی در فایل‌های_track شده خالی بود | `apps/api/src/config/env.ts:37-40`، `.env.example` | بازبینی استاتیک |
| بکاپ و بازیابی | **NOT TESTED** | — | اسکریپت‌های `scripts/backup.sh`/`restore.sh` در فازهای قبل فقط dry-run/refusal تست شده‌اند؛ دریل واقعی روی هاست در این ممیزی اجرا نشد | `scripts/`، `docs/DEPLOYMENT.md §9` | تست‌نشده — جزو گیت انتشار (B-1) |

## آزمون ۹: مدیریت اطلاعات و حریم خصوصی

| عنوان تست | وضعیت | شدت ریسک | شواهد | فایل یا مسیر مرتبط | توضیحات |
|---|---|---|---|---|---|
| افشای اطلاعات کاربران | PASS | Informational | کاربر عادی به لیست/پروفایل کاربران دسترسی ندارد (`403`)؛ اندپوینت‌های عمومی فقط فیلدهای نمایشی را برمی‌گردانند | `users.routes.ts`، روت‌های `/public/*` | تست زنده + بازبینی projection |
| دسترسی به اسناد خصوصی | PASS | Informational | مدیای private بدون احراز `404` (آزمون ۵)؛ اسناد مالی از همان سرویس مدیا رد می‌شوند | `media.routes.ts` | تست زنده |
| Audit Log | PASS | Informational | اکشن‌های حساس (login، publish، expense، settings) در فید فعالیت اخیر داشبورد دیده شدند؛ در کد برای همه اکشن‌های مالی/محتوایی `writeAudit` صدا زده می‌شود | `apps/api/src/lib/audit.ts`، روت‌های finance/cms | پوشش زنده تأیید شد؛ ضد دستکاری در سطح DB (append-only role/trigger) وجود ندارد — نکته اطلاعاتی |
| اطلاعات حساس در Logها | **FAIL** | **Low** | مسیرهای redact فعلی: cookie، authorization، password، donorPhone، set-cookie. اما `body.code` (TOTP)، `body.token` (ریست/چالش MFA) و فیلدهای donor (نام/ایمیل) در لیست نیستند و هندلر خطا شیء خطا را لاگ می‌کند؛ محتوای واقعی لاگ runtime واکشی نشد | `apps/api/src/server.ts:51-60`، `lib/errors.ts:86` | یافته F-06 (مدرک کدی؛ شدت به‌دلیل پنجره کوتاه اعتبار توکن‌ها Low) |
| یکپارچگی تراکنش‌ها (idempotency) | PARTIAL | Low | در کد: callback پرداخت با کلید idempotency شناسایی و replay به no-op تبدیل می‌شود؛ چون درگاه واقعی در این ریلیز پیکربندی نشده (R1)، فلو callback زنده تست نشد | `apps/api/src/finance/payments.ts:12,59-75` | کد قوی؛ runtime بازنشده |
| دستکاری گزارش‌های مالی توسط غیرمجاز | PASS | Informational | کاربر عادی: ثبت کمک دستی `404` ماسک‌شده گرفت؛ خودتأییدی هزینه توسط سازنده با `403 Maker-checker` رد شد | `finance.routes.ts:268,445` | تست زنده (maker-checker) |

## آزمون ۱۰: وابستگی‌ها و آسیب‌پذیری‌های شناخته‌شده

`npm audit` در تاریخ ممیزی اجرا شد: **۱۲ آسیب‌پذیری (۲ Critical، ۳ High، ۷ Moderate)**. تحلیل قابلیت وصول (reachability) برای هر مورد:

| عنوان تست | وضعیت | شدت ریسک | شواهد | فایل یا مسیر مرتبط | توضیحات |
|---|---|---|---|---|---|
| اجرای npm audit و فهرست‌برداری | PASS | Informational | خروجی کامل audit در محیط ممیزی ثبت شد؛ نسخه‌های نصب‌شده: next ‏15.5.31، fastify ‏5.12.10، drizzle-orm ‏0.45.4، exceljs ‏4.4.0 | `package.json`ها، `node_modules/*/package.json` | خودِ اجرا موفق؛ نتیجه در دو ردیف بعد قضاوت شده |
| وابستگی‌های درخت production | **FAIL** | **Medium** | `exceljs@4.4.0` (مستقیم، runtime) از طریق `unzipper` (Zip Slip، High) و `uuid` (Moderate) آسیب‌پذیر است؛ `postcss` (High، از طریق next) در مسیر build-time است نه runtime. جست‌وجوی کد: exceljs فقط برای **ساختن** خروجی XLSX از داده دیتابیس استفاده می‌شود و هیچ مسیر parse کردن فایل XLSX آپلودشده کاربر یافت نشد — پس قابلیت وصول پایین است ولی پکیج آسیب‌پذیر داخل ایمیج پروداکشن هست | `apps/api/package.json` (exceljs)، `apps/web/package.json` (next) | یافته F-07؛ شدت Medium به‌دلیل حضور در درخت production، با وجود قابلیت وصول پایین |
| وابستگی‌های dev-only | PARTIAL | Low | `vitest` و `tinypool` (Critical در audit) ابزار تست‌اند و در ایمیج production با `npm prune --omit=dev` حذف می‌شوند (در Dockerfile تأیید شد)؛ ریسکشان متوجه ماشین توسعه/CI است نه سرور production. `drizzle-kit` و `esbuild` هم از همین جنس‌اند | `apps/api/Dockerfile` (مرحله prune)، `apps/api/package.json:39-42` | در production runtime عملاً غایب‌اند؛ در محیط توسعه باید آپدیت شوند |

---

## یافته‌ها (به ترتیب شدت)

### F-07 — Medium — وابستگی آسیب‌پذیر در درخت production (`exceljs`/`unzipper`)
- **شواهد:** `npm audit` (این ممیزی): exceljs@4.4.0 → unzipper Zip-Slip (High)؛ تحلیل وصول: هیچ parse فایل آپلودشده‌ای پیدا نشد، خروجی‌ها از دیتابیس ساخته می‌شوند.
- **راهکار:** یا exceljs به نسخه رفع‌شده ارتقا داده شود (پس از تست کامل درخت — قبلاً تلاش override ناموفق بوده و نباید کورکورانه تکرار شود)، یا تولید XLSX با کتابخانه سبک‌تری جایگزین شود. تا آن زمان: گیت `npm audit` در CI با triage مستند؛ بررسی شود هیچ مسیر خواندن XLSX کاربر اضافه نشود.

### F-01 — Low — خطای ۵۰۰ روی ورودی بدشکل مدیا
- **شواهد:** `GET /public/media/abc/card` → 500؛ شناسه traversal → 500؛ آپلود polyglot PNG → 500؛ در مقابل UUID ناموجود → 404 و فایل متنی/HTML → 400.
- **راهکار:** اعتبارسنجی فرمت UUID برای پارامتر `:id` قبل از کوئری (۴۰۰)، و گرفتن خطاهای decode در sharp و برگرداندن `VALIDATION` (۴۰۰). فایل‌ها: `media.routes.ts` و `media.service.ts`.

### F-02 — Low — اوراکل زمانی شمارش کاربر در ورود
- **شواهد:** زمان پاسخ کاربر ناشناخته ۴ms در برابر رمز اشتباه ۳۶ms؛ کد قبل از verify برای کاربر ناشناخته fail می‌کند (`auth.service.ts:153`).
- **راهکار:** برای کاربر ناشناخته/غیرفعال یک verify ساختگی روی هش Argon2id ثابت اجرا شود تا زمان دو مسیر هم‌مرتبه شود.

### F-03 — Low — نبود rate-limit در لایه API و قفل صرفاً per-IP
- **شواهد:** ۲۰ تلاش ورود با ایمیل‌های متفاوت پشت سر هم: صفر `429`. throttle روی جفت (email|IP) کلید می‌خورد (`throttle.ts:23-24`) پس چرخش IP قفل حساب را دور می‌زند؛ nginx لبه (۱۰r/m برای auth) تنها سد سراسری است.
- **راهکار:** `@fastify/rate-limit` سراسری + سفت‌تر روی auth؛ شمارنده سراسری خطای هر حساب فارغ از IP (مثلاً در DB) با آستانه بالاتر؛ حفظ زون‌های nginx.

### F-04 — Low — وابستگی کامل هدرهای امنیتی به nginx
- **شواهد:** وب مستقیم (بدون nginx): CSP و HSTS غایب و `X-Powered-By: Next.js` حاضر؛ API مستقیم: فقط `nosniff` و `referrer-policy`. در `next.config.ts:14-15` عمداً CSP به nginx واگذار شده و کانفیگ nginx پروداکشن درست است (locationها هدر override ندارند).
- **راهکار:** `poweredByHeader: false` در next.config؛ افزودن CSP/HSTS همسان در `headers()` وب به‌عنوان defense-in-depth (با هم‌تراز کردن مقادیر با nginx تا CSPهای تکراری تداخل نکنند).

### F-06 — Low — شکاف‌های redaction در لاگ‌ها (مدرک کدی)
- **شواهد:** لیست redact شامل password و donorPhone هست ولی `body.code` (TOTP)، `body.token` (ریست/چالش MFA) و نام/ایمیل اهداکننده نیست؛ هندلر خطا شیء خطا را لاگ می‌کند (`errors.ts:86`). محتوای واقعی لاگ در این ممیزی واکشی نشد.
- **راهکار:** افزودن مسیرهای `req.body.code`، `req.body.token`، `req.body.donorName`، `req.body.donorEmail` و هدر `x-csrf-token` به لیست redact؛ پس از اصلاح، یک تست لاگ کنترل‌شده انجام شود.

### F-05 — Informational — `server_tokens` در nginx پروداکشن تنظیم نشده
- **راهکار:** افزودن `server_tokens off;` در `nginx/prod.conf`.

### F-08 — Informational — تک‌حسابی بودن دیتابیس و health عمومی
- **شواهد:** اپ تولیدی با همان کاربر مالک دیتابیس وصل می‌شود؛ `/health/ready` وضعیت db/redis را عمومی نشان می‌دهد (حداقلی و متعارف).
- **راهکار (پس از انتشار):** تفکیک نقش migrator (مالک) از runtime (فقط DML) در ران‌بوک؛ health در وضعیت فعلی قابل قبول است.

## امتیازدهی (بر اساس شواهد؛ تست‌نشده‌ها موفق فرض نشدند)

| حوزه | امتیاز (/100) | مبنای امتیاز |
|---|---|---|
| امنیت کاربردی (Application Security) | **76** | XSS و آپلود قوی (زنده)؛ کسر برای F-01 و عمق CSP (F-04) |
| امنیت API | **78** | احراز/مجوز/اعتبارسنجی قوی در تست زنده؛ کسر برای rate-limit لایه API (F-03) و اعتبارسنجی پارامتر مسیر (F-01) |
| احراز هویت و مجوز (AuthN/AuthZ) | **86** | Argon2id استاندارد OWASP، قفل brute-force زنده، ضد fixation، maker-checker، موتور مجوز تست‌شده؛ کسر برای اوراکل زمانی (F-02) و کلید per-IP throttle |
| امنیت زیرساخت (Infrastructure) | **58** | کانفیگ استاتیک Docker/nginx/compose قوی است اما کل runtime (build/up، ‏`nginx -t`، TLS، دریل بکاپ) در سندباکس قابل اجرا نبود و `NOT TESTED` ماند |
| حفاظت از داده (Data Protection) | **80** | هش توکن‌ها، AES-256-GCM برای TOTP، مدیای خصوصی، audit coverage؛ کسر برای شکاف redaction لاگ (F-06) و تک‌حسابی بودن DB (F-08) |
| **امتیاز کلی** | **76** | میانگین ساده پنج حوزه: (76+78+86+58+80)/5 ≈ 76 |

## آمار تست‌ها (۵۲ ردیف)

| وضعیت | تعداد |
|---|---|
| PASS | 31 |
| FAIL | 6 |
| PARTIAL | 13 |
| NOT TESTED | 2 |

## موانع انتشار عمومی

- **B-1 (گیت عملیاتی، مانع اصلی):** اجرای اولین بوت production روی هاست هدف طبق `docs/DEPLOYMENT.md §9` — بیلد و اجرای Docker، ‏`nginx -t`، صدور و بررسی TLS، migrate/seed، و دریل واقعی بکاپ/بازیابی. همه این‌ها در این ممیزی `NOT TESTED` ماندند چون سندباکس Docker/nginx/PostgreSQL نیتیو نداشت.
- **B-2:** تعیین تکلیف F-07 (ارتقا/جایگزینی exceljs یا پذیرش ریسک مستند با استدلال عدم قابلیت وصول + گیت audit در CI) پیش از انتشار عمومی.
- F-01 تا F-06 مانع انتشار نیستند ولی باید در اولین چرخه اصلاح (F-01 و F-02 سریع و کم‌هزینه‌اند) انجام شوند.

## حکم نهایی

### B — پروژه فقط برای استقرار آزمایشی (Staging) مناسب است و قبل از انتشار عمومی نیاز به اصلاح دارد.

**دلیل فنی:**
- **چرا C نیست:** در ۵۲ بررسی زنده و بازبینی کد، هیچ دور زدن احراز هویت، شکستن مجوز، تزریق موفق، XSS ذخیره‌شده/بازتابی، دسترسی به مدیای خصوصی یا خودتأییدی مالی مشاهده نشد؛ کنترل‌های کلیدی (Argon2id، throttle با قفل واقعی `429`، CSRF سه‌حالته، maker-checker، ماسک‌کردن 404، sanitize هنگام نوشتن، magic-byte آپلود) هم در کد و هم زنده اثبات شدند.
- **چرا A نیست:** (۱) کل سطح runtime زیرساختی (Docker build/up، پیکربندی و اجرای nginx، TLS واقعی، دریل بکاپ/بازیابی) در محیط ممیزی قابل اجرا نبود و طبق دستور ممیزی «موفق فرض نشد» — تا وقتی §9 روی هاست هدف اجرا و تأیید نشود، صدور حکم آمادگی انتشار عمومی مستند نیست. (۲) یک یافته Medium در درخت وابستگی production باز است (F-07). (۳) چند Low (F-01 تا F-04) اصلاح سریع می‌خواهند و تا قبل از انتشار بهتر است بسته شوند.

پس از اجرای B-1 و تعیین تکلیف B-2 و اصلاح F-01/F-02، این پروژه بر اساس همین شواهد کاندید حکم A خواهد بود.
