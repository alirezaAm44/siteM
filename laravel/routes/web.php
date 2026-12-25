<?php

use App\Http\Controllers\Admin\AdjustmentAdminController;
use App\Http\Controllers\Admin\AuditAdminController;
use App\Http\Controllers\Admin\CampaignAdminController;
use App\Http\Controllers\Admin\CategoryController;
use App\Http\Controllers\Admin\ContactAdminController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\DonationAdminController;
use App\Http\Controllers\Admin\ExpenseAdminController;
use App\Http\Controllers\Admin\MediaAdminController;
use App\Http\Controllers\Admin\NewsAdminController;
use App\Http\Controllers\Admin\PageAdminController;
use App\Http\Controllers\Admin\ProfileController;
use App\Http\Controllers\Admin\PublicReportAdminController;
use App\Http\Controllers\Admin\SavedFilterController;
use App\Http\Controllers\Admin\SeriesController;
use App\Http\Controllers\Admin\SettingsAdminController;
use App\Http\Controllers\Admin\SliderAdminController;
use App\Http\Controllers\Admin\TranslationAdminController;
use App\Http\Controllers\Admin\UserController;
use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Auth\MfaController;
use App\Http\Controllers\Auth\PasswordResetController;
use App\Http\Controllers\ContactController;
use App\Http\Controllers\DonateController;
use App\Http\Controllers\HomeController;
use App\Http\Controllers\PublicCampaignController;
use App\Http\Controllers\PublicNewsController;
use App\Http\Controllers\PublicPageController;
use App\Http\Controllers\PublicReportController;
use App\Http\Controllers\SearchController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return redirect('/fa');
})->name('home.redirect');

/* ---------------- Public site (/{locale}) ---------------- */
Route::prefix('{locale}')->whereIn('locale', ['fa', 'ar', 'en'])->group(function () {
    Route::get('/', [HomeController::class, 'index'])->name('public.home');

    Route::get('/campaigns', [PublicCampaignController::class, 'index'])->name('public.campaigns.index');
    Route::get('/campaigns/{slug}', [PublicCampaignController::class, 'show'])->name('public.campaigns.show');
    Route::post('/campaigns/{slug}/donate', [DonateController::class, 'store'])
        ->middleware('throttle:public-forms')->name('public.donate.store');
    Route::get('/donate/{reference}', [DonateController::class, 'status'])->name('public.donate.status');

    Route::get('/news', [PublicNewsController::class, 'index'])->name('public.news.index');
    Route::get('/news/{slug}', [PublicNewsController::class, 'show'])->name('public.news.show');

    Route::get('/reports', [PublicReportController::class, 'index'])->name('public.reports.index');
    Route::get('/reports/{slug}', [PublicReportController::class, 'show'])->name('public.reports.show');

    Route::get('/search', SearchController::class)->name('public.search');

    Route::get('/contact', [ContactController::class, 'create'])->name('public.contact');
    Route::post('/contact', [ContactController::class, 'store'])
        ->middleware('throttle:public-forms')->name('public.contact.store');

    Route::get('/pages/{slug}', [PublicPageController::class, 'show'])->name('public.pages.show');
});

/* ---------------- Authentication ---------------- */
Route::prefix('admin')->group(function () {
    Route::get('/login', [LoginController::class, 'create'])->middleware('guest')->name('admin.login');
    Route::post('/login', [LoginController::class, 'store'])->middleware('guest')->name('admin.login.attempt');

    Route::get('/password/forgot', [PasswordResetController::class, 'forgot'])
        ->middleware('guest')->name('admin.password.forgot');
    Route::post('/password/forgot', [PasswordResetController::class, 'sendLink'])
        ->middleware(['guest', 'throttle:public-forms'])->name('admin.password.send');
    Route::get('/password/reset/{token}', [PasswordResetController::class, 'resetForm'])
        ->middleware('guest')->name('admin.password.reset-form');
    Route::post('/password/reset', [PasswordResetController::class, 'reset'])
        ->middleware('guest')->name('admin.password.reset');
});

Route::prefix('admin')->middleware('auth')->group(function () {
    Route::get('/mfa', [MfaController::class, 'challenge'])->name('admin.mfa.challenge');
    Route::post('/mfa', [MfaController::class, 'verify'])
        ->middleware('throttle:public-forms')->name('admin.mfa.verify');
    Route::post('/logout', [LoginController::class, 'destroy'])->name('admin.logout');
});

/* ---------------- Admin panel ---------------- */
Route::prefix('admin')->middleware(['auth', 'mfa'])->group(function () {
    Route::get('/', DashboardController::class)->name('admin.dashboard');

    // Profile + MFA management
    Route::get('/profile', [ProfileController::class, 'show'])->name('admin.profile');
    Route::post('/profile', [ProfileController::class, 'update'])->name('admin.profile.update');
    Route::post('/profile/password', [ProfileController::class, 'updatePassword'])->name('admin.profile.password');
    Route::get('/profile/mfa', [MfaController::class, 'setup'])->name('admin.mfa.setup');
    Route::post('/profile/mfa/enable', [MfaController::class, 'enable'])
        ->middleware('password.confirm')->name('admin.mfa.enable');
    Route::post('/profile/mfa/disable', [MfaController::class, 'disable'])
        ->middleware('password.confirm')->name('admin.mfa.disable');

    // Users & permissions
    Route::get('/users', [UserController::class, 'index'])->middleware('permission:users:read')->name('admin.users.index');
    Route::get('/users/create', [UserController::class, 'create'])->middleware('permission:users:create')->name('admin.users.create');
    Route::post('/users', [UserController::class, 'store'])->middleware('permission:users:create')->name('admin.users.store');
    Route::get('/users/{user}/edit', [UserController::class, 'edit'])->middleware('permission:users:read')->name('admin.users.edit');
    Route::post('/users/{user}', [UserController::class, 'update'])->middleware('permission:users:update')->name('admin.users.update');
    Route::post('/users/{user}/grants', [UserController::class, 'syncGrantsEndpoint'])->middleware('permission:users:manage_permissions')->name('admin.users.grants');
    Route::post('/users/{user}/mfa-reset', [UserController::class, 'resetMfa'])->middleware('permission:users:update')->name('admin.users.mfa-reset');

    // Categories & series
    Route::get('/categories', [CategoryController::class, 'index'])->middleware('permission:campaign_categories:read')->name('admin.categories.index');
    Route::get('/categories/create', [CategoryController::class, 'create'])->middleware('permission:campaign_categories:create')->name('admin.categories.create');
    Route::post('/categories', [CategoryController::class, 'store'])->middleware('permission:campaign_categories:create')->name('admin.categories.store');
    Route::get('/categories/{category}/edit', [CategoryController::class, 'edit'])->middleware('permission:campaign_categories:read')->name('admin.categories.edit');
    Route::post('/categories/{category}', [CategoryController::class, 'update'])->middleware('permission:campaign_categories:update')->name('admin.categories.update');
    Route::delete('/categories/{category}', [CategoryController::class, 'destroy'])->middleware('permission:campaign_categories:delete')->name('admin.categories.destroy');

    Route::get('/series', [SeriesController::class, 'index'])->middleware('permission:campaign_series:read')->name('admin.series.index');
    Route::get('/series/create', [SeriesController::class, 'create'])->middleware('permission:campaign_series:create')->name('admin.series.create');
    Route::post('/series', [SeriesController::class, 'store'])->middleware('permission:campaign_series:create')->name('admin.series.store');
    Route::get('/series/{series}/edit', [SeriesController::class, 'edit'])->middleware('permission:campaign_series:read')->name('admin.series.edit');
    Route::post('/series/{series}', [SeriesController::class, 'update'])->middleware('permission:campaign_series:update')->name('admin.series.update');
    Route::delete('/series/{series}', [SeriesController::class, 'destroy'])->middleware('permission:campaign_series:delete')->name('admin.series.destroy');

    // Campaigns
    Route::get('/campaigns', [CampaignAdminController::class, 'index'])->middleware('permission:campaigns:read')->name('admin.campaigns.index');
    Route::get('/campaigns/create', [CampaignAdminController::class, 'create'])->middleware('permission:campaigns:create')->name('admin.campaigns.create');
    Route::post('/campaigns', [CampaignAdminController::class, 'store'])->middleware('permission:campaigns:create')->name('admin.campaigns.store');
    Route::get('/campaigns/{campaign}/edit', [CampaignAdminController::class, 'edit'])->middleware('permission:campaigns:read')->name('admin.campaigns.edit');
    Route::post('/campaigns/{campaign}', [CampaignAdminController::class, 'update'])->middleware('permission:campaigns:read')->name('admin.campaigns.update');
    Route::post('/campaigns/{campaign}/publish', [CampaignAdminController::class, 'publish'])->middleware('permission:campaigns:publish')->name('admin.campaigns.publish');
    Route::post('/campaigns/{campaign}/unpublish', [CampaignAdminController::class, 'unpublish'])->middleware('permission:campaigns:publish')->name('admin.campaigns.unpublish');
    Route::delete('/campaigns/{campaign}', [CampaignAdminController::class, 'destroy'])->middleware('permission:campaigns:delete')->name('admin.campaigns.destroy');

    // Donations
    Route::get('/donations', [DonationAdminController::class, 'index'])->middleware('permission:donations:read')->name('admin.donations.index');
    Route::get('/donations/manual', [DonationAdminController::class, 'create'])->middleware('permission:donations:create')->name('admin.donations.manual');
    Route::post('/donations/manual', [DonationAdminController::class, 'storeManual'])->middleware('permission:donations:create')->name('admin.donations.store-manual');
    Route::get('/donations/export', [DonationAdminController::class, 'export'])->middleware('permission:donations:export')->name('admin.donations.export');
    Route::get('/donations/{donation}', [DonationAdminController::class, 'show'])->middleware('permission:donations:read')->name('admin.donations.show');

    // Expenses (maker-checker)
    Route::get('/expenses', [ExpenseAdminController::class, 'index'])->middleware('permission:expenses:read')->name('admin.expenses.index');
    Route::get('/expenses/create', [ExpenseAdminController::class, 'create'])->middleware('permission:expenses:create')->name('admin.expenses.create');
    Route::post('/expenses', [ExpenseAdminController::class, 'store'])->middleware('permission:expenses:create')->name('admin.expenses.store');
    Route::get('/expenses/export', [ExpenseAdminController::class, 'export'])->middleware('permission:expenses:export')->name('admin.expenses.export');
    Route::get('/expenses/{expense}/edit', [ExpenseAdminController::class, 'edit'])->middleware('permission:expenses:read')->name('admin.expenses.edit');
    Route::post('/expenses/{expense}', [ExpenseAdminController::class, 'update'])->middleware('permission:expenses:read')->name('admin.expenses.update');
    Route::post('/expenses/{expense}/submit', [ExpenseAdminController::class, 'submit'])->middleware('permission:expenses:create')->name('admin.expenses.submit');
    Route::post('/expenses/{expense}/approve', [ExpenseAdminController::class, 'approve'])->middleware('permission:expenses:approve')->name('admin.expenses.approve');
    Route::post('/expenses/{expense}/reject', [ExpenseAdminController::class, 'reject'])->middleware('permission:expenses:approve')->name('admin.expenses.reject');
    Route::delete('/expenses/{expense}', [ExpenseAdminController::class, 'destroy'])->middleware('permission:expenses:update')->name('admin.expenses.destroy');

    // Financial adjustments
    Route::get('/adjustments', [AdjustmentAdminController::class, 'index'])->middleware('permission:donations:read')->name('admin.adjustments.index');
    Route::get('/adjustments/create', [AdjustmentAdminController::class, 'create'])->middleware('permission:expenses:create')->name('admin.adjustments.create');
    Route::post('/adjustments', [AdjustmentAdminController::class, 'store'])->middleware('permission:expenses:create')->name('admin.adjustments.store');
    Route::delete('/adjustments/{adjustment}', [AdjustmentAdminController::class, 'destroy'])->middleware('permission:expenses:create')->name('admin.adjustments.destroy');

    // Media
    Route::get('/media', [MediaAdminController::class, 'index'])->middleware('permission:media:read')->name('admin.media.index');
    Route::post('/media', [MediaAdminController::class, 'store'])->middleware('permission:media:create')->name('admin.media.store');
    Route::get('/media/{media}/download', [MediaAdminController::class, 'download'])->middleware('permission:media:read')->name('admin.media.download');
    Route::delete('/media/{media}', [MediaAdminController::class, 'destroy'])->middleware('permission:media:delete')->name('admin.media.destroy');

    // News
    Route::get('/news', [NewsAdminController::class, 'index'])->middleware('permission:news:read')->name('admin.news.index');
    Route::get('/news/create', [NewsAdminController::class, 'create'])->middleware('permission:news:create')->name('admin.news.create');
    Route::post('/news', [NewsAdminController::class, 'store'])->middleware('permission:news:create')->name('admin.news.store');
    Route::get('/news/{news}/edit', [NewsAdminController::class, 'edit'])->middleware('permission:news:read')->name('admin.news.edit');
    Route::post('/news/{news}', [NewsAdminController::class, 'update'])->middleware('permission:news:update')->name('admin.news.update');
    Route::post('/news/{news}/publish', [NewsAdminController::class, 'publish'])->middleware('permission:news:publish')->name('admin.news.publish');
    Route::post('/news/{news}/unpublish', [NewsAdminController::class, 'unpublish'])->middleware('permission:news:publish')->name('admin.news.unpublish');
    Route::delete('/news/{news}', [NewsAdminController::class, 'destroy'])->middleware('permission:news:delete')->name('admin.news.destroy');

    // Pages
    Route::get('/pages', [PageAdminController::class, 'index'])->middleware('permission:pages:read')->name('admin.pages.index');
    Route::get('/pages/create', [PageAdminController::class, 'create'])->middleware('permission:pages:create')->name('admin.pages.create');
    Route::post('/pages', [PageAdminController::class, 'store'])->middleware('permission:pages:create')->name('admin.pages.store');
    Route::get('/pages/{page}/edit', [PageAdminController::class, 'edit'])->middleware('permission:pages:read')->name('admin.pages.edit');
    Route::post('/pages/{page}', [PageAdminController::class, 'update'])->middleware('permission:pages:update')->name('admin.pages.update');
    Route::post('/pages/{page}/publish', [PageAdminController::class, 'publish'])->middleware('permission:pages:publish')->name('admin.pages.publish');
    Route::post('/pages/{page}/unpublish', [PageAdminController::class, 'unpublish'])->middleware('permission:pages:publish')->name('admin.pages.unpublish');
    Route::delete('/pages/{page}', [PageAdminController::class, 'destroy'])->middleware('permission:pages:delete')->name('admin.pages.destroy');

    // Slider (site presentation, gated by settings:update — documented mapping)
    Route::get('/slider', [SliderAdminController::class, 'index'])->middleware('permission:settings:read')->name('admin.slider.index');
    Route::get('/slider/create', [SliderAdminController::class, 'create'])->middleware('permission:settings:update')->name('admin.slider.create');
    Route::post('/slider', [SliderAdminController::class, 'store'])->middleware('permission:settings:update')->name('admin.slider.store');
    Route::get('/slider/{slider}/edit', [SliderAdminController::class, 'edit'])->middleware('permission:settings:read')->name('admin.slider.edit');
    Route::post('/slider/{slider}', [SliderAdminController::class, 'update'])->middleware('permission:settings:update')->name('admin.slider.update');
    Route::delete('/slider/{slider}', [SliderAdminController::class, 'destroy'])->middleware('permission:settings:update')->name('admin.slider.destroy');

    // Public reports
    Route::get('/reports', [PublicReportAdminController::class, 'index'])->middleware('permission:public_reports:read')->name('admin.reports.index');
    Route::get('/reports/create', [PublicReportAdminController::class, 'create'])->middleware('permission:public_reports:create')->name('admin.reports.create');
    Route::post('/reports', [PublicReportAdminController::class, 'store'])->middleware('permission:public_reports:create')->name('admin.reports.store');
    Route::get('/reports/{report}/edit', [PublicReportAdminController::class, 'edit'])->middleware('permission:public_reports:read')->name('admin.reports.edit');
    Route::post('/reports/{report}', [PublicReportAdminController::class, 'update'])->middleware('permission:public_reports:read')->name('admin.reports.update');
    Route::post('/reports/{report}/submit', [PublicReportAdminController::class, 'submit'])->middleware('permission:public_reports:update')->name('admin.reports.submit');
    Route::post('/reports/{report}/approve', [PublicReportAdminController::class, 'approve'])->middleware('permission:public_reports:approve')->name('admin.reports.approve');
    Route::post('/reports/{report}/reject', [PublicReportAdminController::class, 'reject'])->middleware('permission:public_reports:approve')->name('admin.reports.reject');
    Route::post('/reports/{report}/publish', [PublicReportAdminController::class, 'publish'])->middleware('permission:public_reports:publish')->name('admin.reports.publish');
    Route::delete('/reports/{report}', [PublicReportAdminController::class, 'destroy'])->middleware('permission:public_reports:update')->name('admin.reports.destroy');

    // AI translations
    Route::get('/translations', [TranslationAdminController::class, 'index'])->middleware('permission:translations:update')->name('admin.translations.index');
    Route::post('/translations', [TranslationAdminController::class, 'store'])->middleware('permission:translations:update')->name('admin.translations.store');
    Route::post('/translations/{job}/approve', [TranslationAdminController::class, 'approve'])->middleware('permission:translations:update')->name('admin.translations.approve');
    Route::post('/translations/{job}/reject', [TranslationAdminController::class, 'reject'])->middleware('permission:translations:update')->name('admin.translations.reject');
    Route::post('/translations/{job}/retry', [TranslationAdminController::class, 'retry'])->middleware('permission:translations:update')->name('admin.translations.retry');

    // Settings
    Route::get('/settings', [SettingsAdminController::class, 'index'])->middleware('permission:settings:read')->name('admin.settings.index');
    Route::post('/settings', [SettingsAdminController::class, 'update'])->middleware('permission:settings:update')->name('admin.settings.update');

    // Contact inbox (settings:read gate — documented mapping)
    Route::get('/contact', [ContactAdminController::class, 'index'])->middleware('permission:settings:read')->name('admin.contact.index');
    Route::get('/contact/{contactMessage}', [ContactAdminController::class, 'show'])->middleware('permission:settings:read')->name('admin.contact.show');
    Route::delete('/contact/{contactMessage}', [ContactAdminController::class, 'destroy'])->middleware('permission:settings:update')->name('admin.contact.destroy');

    // Audit log
    Route::get('/audit', [AuditAdminController::class, 'index'])->middleware('permission:audit_logs:read')->name('admin.audit.index');
    Route::get('/audit/export', [AuditAdminController::class, 'export'])->middleware('permission:audit_logs:export')->name('admin.audit.export');

    // Saved filters
    Route::post('/saved-filters', [SavedFilterController::class, 'store'])->name('admin.saved-filters.store');
    Route::delete('/saved-filters/{savedFilter}', [SavedFilterController::class, 'destroy'])->name('admin.saved-filters.destroy');
});

Route::fallback(function () {
    return response()->view('errors.404', [], 404);
});
