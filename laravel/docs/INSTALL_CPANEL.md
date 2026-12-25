# cPanel shared-hosting installation

This application is designed for standard shared hosting: PHP 8.2+,
MySQL/MariaDB, Apache, document root pointing at `public/`, and a cron
dashboard. No Node.js, Redis or Docker involved.

## 0. Hosting requirements to confirm

- PHP ≥ 8.2 with extensions: pdo_mysql, mbstring, openssl, tokenizer, xml,
  ctype, json, bcmath, fileinfo, gd, zip, intl (recommended)
- MySQL 8 / MariaDB 10.4+, at least 200 MB disk for code+media
- SSL certificate (Let's Encrypt via cPanel) — the app assumes HTTPS in production
- Cron jobs (1-min entry) and SSH or cPanel "Terminal" access (most hosts have it)

## 1. Upload the application

1. In cPanel → **File Manager**, create `~/miandar/` (outside `public_html` if
   possible) and upload the `laravel/` contents there.
2. Point the document root at `~/miandar/public`:
   - addon domain / subdomain: set its document root to `~/miandar/public`, or
   - main domain: create `~/miandar/public/.htaccess` handled by step 3b.
3. Verify `public/.htaccess`, `.htaccess` (root guard) and `storage/app/.htaccess`
   are present.

### 3b. If the document root cannot point at `public/`

If the host forces `public_html`, use this layout:

```
public_html/            ← copy of laravel/public/* (index.php, .htaccess, assets/)
~/miandar/              ← the rest of the app (app/, config/, storage/, vendor/)
```

and edit `public_html/index.php` to require `__DIR__.'/../miandar/vendor/autoload.php'`
and bootstrap `__DIR__.'/../miandar/bootstrap/app.php'`. Keep everything except
`public/` outside the web root.

## 2. Create the database

cPanel → **MySQL Databases**: create `user_miandar` + user, grant ALL.
Note credentials for `.env`.

## 3. Install Composer dependencies

Preferred (Terminal/SSH in `~/miandar`):

```bash
composer install --no-dev --optimize-autoloader
```

If your host has no Composer binary, download `composer.phar` (composer.org)
into `~/miandar` and run `php composer.phar install --no-dev --optimize-autoloader`.
A vendor archive built on your own machine also works — copy `vendor/` as-is
(same PHP version!), then run `composer dump-autoload -o` if allowed.

## 4. Environment

Copy `.env.example` to `.env` and set:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://yourdomain.tld
DB_CONNECTION=mysql
DB_DATABASE=…
DB_USERNAME=…
DB_PASSWORD=…
SESSION_DRIVER=database
CACHE_STORE=database
QUEUE_CONNECTION=sync
SEED_ADMIN_EMAIL=you@example.com
SEED_ADMIN_PASSWORD=<a-strong-password>
```

`APP_KEY` is generated in step 5. **Never commit `.env`.**

## 5. Key, migrations, seed, storage

```bash
php artisan key:generate
php artisan migrate --force
php artisan db:seed --force        # settings + categories + about + your admin
php artisan storage:link           # if symlinks are allowed on the host
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

If `storage:link` is not permitted, uploaded public media still works via the
`media/{uuid}` redirect routes — but symlinked is faster.

## 6. Permissions

Make writable by the web user: `storage/`, `bootstrap/cache/`.
In cPanel File Manager: chmod 775 on those trees (never 777).

## 7. Cron

cPanel → **Cron Jobs** → add:

```
* * * * * cd /home/USER/miandar && /usr/local/bin/php artisan schedule:run >> /dev/null 2>&1
```

(One-minutely `schedule:run` drives the Laravel scheduler: daily session
prune + nightly backup.)

## 8. Verify

1. Open `https://yourdomain.tld/` → redirects to `/fa`.
2. Log in at `/admin/login`, complete MFA setup (Profile).
3. Upload a test image in Media; confirm it renders at `/media/{uuid}`.
4. Create a test donation (manual) and an export (CSV).
5. `php artisan miandar:backup` once manually; confirm files in `storage/backups/`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| 500 "vendor/autoload.php not found" | run step 3; check `index.php` paths (3b) |
| 403 on `/` | document root not pointing at `public/` (step 3b) |
| White page / "No application encryption key" | `php artisan key:generate` (step 5) missing |
| Uploads fail silently | `storage/app/public-media` not writable (step 6); check `post_max_size`/`upload_max_filesize` ≥ 11M in MultiPHP INI Editor |
| Login loop | `.env` `APP_URL` must exactly match the scheme+host; ensure HTTPS cookie settings (`SESSION_SECURE_COOKIE=true`) |
| Cron not running | use the absolute php path from cPanel's PHP selector |

## Updating

1. Back up (docs/BACKUP.md).
2. Replace code (keep `.env`, `storage/` contents, `vendor/` rebuilt).
3. `php artisan migrate --force && php artisan config:cache && php artisan route:cache`.

## Notes for restricted hosts

- **No SSH/Terminal:** do steps 3/5 via a one-off `installer.php` is *not*
  recommended. Prefer hosts with Terminal; if yours lacks it, build `vendor/`
  locally at the same PHP version and upload it, then run migrations from a
  tiny temporary script that boots the app and calls `Artisan::call('migrate')`
  — delete the script immediately afterwards.
- **Composer restricted but CLI php allowed:** download `composer.phar` locally,
  upload, and invoke with `php composer.phar …`.
