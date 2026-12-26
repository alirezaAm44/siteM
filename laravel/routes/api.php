<?php

use App\Http\Controllers\Api\PaymentCallbackController;
use App\Http\Controllers\Api\PublicApiController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1/public')->middleware('throttle:api')->group(function () {
    Route::get('/stats', [PublicApiController::class, 'stats']);
    Route::get('/categories', [PublicApiController::class, 'categories']);
    Route::get('/campaigns', [PublicApiController::class, 'campaigns']);
    Route::get('/campaigns/{slug}', [PublicApiController::class, 'campaign']);
    Route::get('/news', [PublicApiController::class, 'news']);
    Route::get('/news/{slug}', [PublicApiController::class, 'newsPost']);
    Route::get('/pages', [PublicApiController::class, 'pages']);
    Route::get('/pages/{slug}', [PublicApiController::class, 'page']);
    Route::get('/reports', [PublicApiController::class, 'reports']);
    Route::get('/reports/{slug}', [PublicApiController::class, 'report']);
    Route::get('/slider', [PublicApiController::class, 'slider']);
    Route::get('/settings', [PublicApiController::class, 'settings']);
    Route::get('/media/{uuid}/card', [PublicApiController::class, 'mediaCard'])
        ->where('uuid', '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}');
});

// Server-to-server gateway callback (signature-verified; see PaymentService).
Route::post('/v1/payments/callback', PaymentCallbackController::class)
    ->middleware('throttle:api')
    ->name('api.payments.callback');
