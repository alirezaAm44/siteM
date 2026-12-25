<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Daily: prune stale cache tags (database cache driver) + 02:30 backup.
// On shared hosting, run `php artisan schedule:run` from cron every minute.
Schedule::command('cache:prune-stale-tags')->daily();
Schedule::command('miandar:backup')->dailyAt('02:30');
