# Local installation

## Requirements

- PHP 8.2+ with extensions: pdo_mysql (or pdo_sqlite), mbstring, openssl,
  tokenizer, xml, ctype, json, bcmath, fileinfo, gd, zip, intl (recommended)
- Composer 2
- MySQL 8 / MariaDB 10.4+ — or SQLite for a quick look
- Web server: built-in PHP server is enough (`php artisan serve`)

## Steps

```bash
cd laravel
composer install
cp .env.example .env
php artisan key:generate
```

Edit `.env`:

```dotenv
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=miandar
DB_USERNAME=root
DB_PASSWORD=
```

Quick SQLite alternative: `DB_CONNECTION=sqlite` (creates `database/database.sqlite`).

```bash
php artisan migrate
php artisan db:seed                      # settings + categories + about page + admin user
php artisan storage:link                 # public media symlink (optional on shared hosting)
php artisan serve                        # http://127.0.0.1:8000/fa
```

## First sign-in

The seeder creates the first super-admin **only** from
`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `.env` (password ≥ 12 chars);
if they are unset it warns and creates no user. Set them before seeding,
log in at `/admin/login`, then enable MFA in Profile.

## Optional: demo content

```bash
SEED_DEMO_CONTENT=true php artisan db:seed
```

## Cron (schedules)

```cron
* * * * * cd /path/to/laravel && php artisan schedule:run >> /dev/null 2>&1
```

Runs the daily session prune and the 02:30 backup (if enabled).

## Tests

```bash
php artisan test            # full suite (sqlite in-memory)
php artisan test --filter=FinanceTest
```
