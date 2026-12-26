# Backup & restore

## What is backed up

`php artisan miandar:backup` creates `storage/backups/miandar-YYYYMMDD-His/`:

- `database.sql` (MySQL/MariaDB via `mysqldump`) or `database.sqlite`
- `public-media/…` and `private-media/…` (full media trees)

Old backups beyond `BACKUP_KEEP` (default 14) are pruned automatically.
The command is scheduled daily at 02:30 (see `routes/console.php`).

## Off-host copies (important)

A backup on the same disk does not protect against host failure or
compromise. Copy `storage/backups/` off the server regularly (host's backup
tool, SFTP/rsync cron, or cPanel's backup wizard). Keep `.env` backed up
separately and securely — database restores need `APP_KEY` for encrypted
MFA secrets.

## Restore

```bash
# MySQL/MariaDB
mysql -u USER -p DB < storage/backups/miandar-…/database.sql

# media
cp -r storage/backups/miandar-…/public-media/.  storage/app/public-media/
cp -r storage/backups/miandar-…/private-media/. storage/app/private-media/

php artisan config:clear && php artisan cache:clear
```

SQLite deployments: stop the app, replace `database/database.sqlite`,
restart.

## Manual run

```bash
php artisan miandar:backup
```
