<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\NotificationCategory;
use App\Http\Controllers\Controller;
use App\Http\Resources\NotificationResource;
use App\Models\SystemNotification;
use App\Services\AuditLogger;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function __construct(
        private readonly NotificationService $notificationService,
        private readonly AuditLogger $auditLogger,
    ) {
    }

    public function summary(Request $request): JsonResponse
    {
        $user = $request->user();

        $unreadBase = SystemNotification::query()
            ->where('user_id', $user->id)
            ->whereNull('read_at');

        $unreadCount = (clone $unreadBase)->count();
        $criticalCount = (clone $unreadBase)->where('severity', 'critical')->count();

        $latest = SystemNotification::query()
            ->where('user_id', $user->id)
            ->orderByRaw('CASE WHEN read_at IS NULL THEN 0 ELSE 1 END')
            ->latest('id')
            ->limit(8)
            ->get();

        return response()->json([
            'unread_count' => $unreadCount,
            'critical_count' => $criticalCount,
            'items' => NotificationResource::collection($latest)->resolve($request),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = SystemNotification::query()
            ->where('user_id', $user->id)
            ->orderByRaw('CASE WHEN read_at IS NULL THEN 0 ELSE 1 END')
            ->latest('id');

        if ($request->boolean('unread_only')) {
            $query->whereNull('read_at');
        }

        if ($category = trim((string) $request->string('category'))) {
            $query->where('category', $category);
        }

        if ($severity = trim((string) $request->string('severity'))) {
            $query->where('severity', $severity);
        }

        $perPage = min(max((int) $request->integer('per_page', 15), 1), 100);
        $paginator = $query->paginate($perPage);

        $unreadCount = SystemNotification::query()
            ->where('user_id', $user->id)
            ->whereNull('read_at')
            ->count();

        return response()->json([
            'data' => NotificationResource::collection($paginator->items())->resolve($request),
            'categories' => NotificationCategory::options(),
            'unread_count' => $unreadCount,
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function markRead(Request $request, SystemNotification $notification): JsonResponse
    {
        if ($notification->user_id !== $request->user()->id) {
            abort(403, 'You cannot modify another user’s notification.');
        }

        if ($notification->read_at === null) {
            $notification->update(['read_at' => now()]);
        }

        $unreadCount = SystemNotification::query()
            ->where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->count();

        return response()->json([
            'notification' => NotificationResource::make($notification->fresh())->resolve($request),
            'unread_count' => $unreadCount,
        ]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $updated = SystemNotification::query()
            ->where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json([
            'message' => sprintf('Marked %d alert(s) as read.', $updated),
            'updated_count' => $updated,
            'unread_count' => 0,
        ]);
    }

    public function scan(Request $request): JsonResponse
    {
        $counts = $this->notificationService->scanAndDispatch();

        $this->auditLogger->log(
            action: 'notifications.scanned',
            summary: sprintf('Ran operational alert scan (%d new notifications dispatched).', $counts['total']),
            newValues: $counts,
            actor: $request->user(),
            request: $request,
        );

        $unreadCount = SystemNotification::query()
            ->where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->count();

        return response()->json([
            'message' => sprintf('Scan complete: %d new alert(s) created.', $counts['total']),
            'counts' => $counts,
            'unread_count' => $unreadCount,
        ]);
    }
}
