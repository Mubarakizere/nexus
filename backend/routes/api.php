<?php

use App\Http\Controllers\Api\V1\AuditLogController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CompanySettingController;
use App\Http\Controllers\Api\V1\FoundationController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/health', [FoundationController::class, 'health']);

    Route::post('/auth/login', [AuthController::class, 'login']);

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);

        Route::get('/roles', [FoundationController::class, 'roles']);
        Route::get('/foundation/overview', [FoundationController::class, 'overview']);
        Route::get('/company-settings', [CompanySettingController::class, 'show']);

        Route::middleware('role:admin')->group(function () {
            Route::put('/company-settings', [CompanySettingController::class, 'update']);
            Route::get('/users', [UserController::class, 'index']);
            Route::post('/users', [UserController::class, 'store']);
            Route::put('/users/{user}', [UserController::class, 'update']);
        });

        Route::middleware('role:admin,manager')->group(function () {
            Route::get('/audit-logs', [AuditLogController::class, 'index']);
        });
    });
});
