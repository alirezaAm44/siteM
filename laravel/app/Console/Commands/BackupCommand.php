<?php
namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Process;
use RuntimeException;

/**
 * Nightly backup: MySQL dump + storage media archive into
 * storage/app/backups/{timestamp}/. Runs via `php artisan schedule:run`
 * from a single crontab line on shared hosting. See docs/BACKUP.md —
 * backups must be copied OFF the server (different location/provider).
 */
class BackupCommand extends Command
{
    protected $signature = 'miandar:backup {--keep=14 : Number of backup sets to keep}';

    protected $description = 'Back up the database and storage/media files';

    public function handle(): int
    {
        $stamp = now()->format('Ymd_His');
        $dir = storage_path('app/backups/'.$stamp);
        if (!is_dir($dir) && !mkdir($dir, 0775, true)) {
            $this->error('Cannot create backup directory: '.$dir);
            return self::FAILURE;
        }

        try {
            $this->backupDatabase($dir);
            $this->backupPath(storage_path('app/public'), $dir.'/public-media');
            $this->backupPath(storage_path('app/private-media'), $dir.'/private-media');
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());
            return self::FAILURE;
        }

        $this->pruneOldBackups(storage_path('app/backups'), (int) $this->option('keep'));
        $this->info('Backup written to '.$dir);
        return self::SUCCESS;
    }

    private function backupDatabase(string $dir): void
    {
        $connection = config('database.connections.'.config('database.default'));
        if (($connection['driver'] ?? null) !== 'mysql') {
            // SQLite (dev/tests): copy the file.
            $database = $connection['database'] ?? null;
            if ($database && $database !== ':memory:' && file_exists($database)) {
                copy($database, $dir.'/database.sqlite');
                return;
            }
            throw new RuntimeException('Unsupported database for backup (no sqlite file, not mysql).');
        }

        $dump = Process::run([
            'mysqldump',
            '--single-transaction',
            '--routines',
            '--host='.($connection['host'] ?? '127.0.0.1'),
            '--port='.($connection['port'] ?? '3306'),
            '--user='.($connection['username'] ?? 'root'),
            '--password='.($connection['password'] ?? ''),
            $connection['database'],
        ]);
        if (!$dump->successful()) {
            throw new RuntimeException('mysqldump failed: '.trim($dump->errorOutput()));
        }
        file_put_contents($dir.'/database.sql', $dump->output());
    }

    private function backupPath(string $source, string $destination): void
    {
        if (!is_dir($source)) {
            return;
        }
        $result = Process::run(['cp', '-a', $source, $destination]);
        if (!$result->successful()) {
            throw new RuntimeException('Copy failed for '.$source.': '.trim($result->errorOutput()));
        }
    }

    private function pruneOldBackups(string $base, int $keep): void
    {
        if (!is_dir($base) || $keep < 1) {
            return;
        }
        $dirs = array_values(array_filter(
            scandir($base) ?: [],
            fn ($name) => $name[0] !== '.' && is_dir($base.'/'.$name)
        ));
        sort($dirs);
        $extra = array_slice($dirs, 0, max(0, count($dirs) - $keep));
        foreach ($extra as $name) {
            Process::run(['rm', '-rf', $base.'/'.$name]);
        }
    }
}
