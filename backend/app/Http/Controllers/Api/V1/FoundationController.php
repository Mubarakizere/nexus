<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\AuditLogResource;
use App\Models\AuditLog;
use App\Models\CompanySetting;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FoundationController extends Controller
{
    public function health(): JsonResponse
    {
        return response()->json([
            'status' => 'ok',
            'service' => 'nexus-api',
            'version' => 'v1',
            'timestamp' => now()->toISOString(),
        ]);
    }

    public function roles(): JsonResponse
    {
        return response()->json([
            'roles' => UserRole::options(),
        ]);
    }

    public function overview(Request $request): JsonResponse
    {
        $roleCounts = User::query()
            ->selectRaw('role, COUNT(*) as total')
            ->groupBy('role')
            ->pluck('total', 'role');

        $recentActivity = $request->user()->hasPermission('view_audit_logs')
            ? AuditLogResource::collection(
                AuditLog::query()->with('user:id,name,email,role')->latest('id')->limit(6)->get()
            )->resolve($request)
            : [];

        return response()->json([
            'stats' => [
                'total_users' => User::query()->count(),
                'active_users' => User::query()->where('is_active', true)->count(),
                'audit_events_count' => AuditLog::query()->count(),
                'role_breakdown' => $roleCounts,
            ],
            'company_settings' => CompanySetting::current(),
            'recent_activity' => $recentActivity,
        ]);
    }
}
