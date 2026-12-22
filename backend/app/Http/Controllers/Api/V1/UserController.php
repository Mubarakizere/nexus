<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\Purchase;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class UserController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = User::query()->orderBy('name');

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        if ($role = trim((string) $request->string('role'))) {
            $query->where('role', $role);
        }

        if ($request->filled('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        $perPage = min(max((int) $request->integer('per_page', 15), 1), 100);
        $paginator = $query->paginate($perPage);

        return response()->json([
            'data' => UserResource::collection($paginator->items())->resolve($request),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', Password::min(8)],
            'role' => ['required', Rule::enum(UserRole::class)],
            'phone' => ['nullable', 'string', 'max:40'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $user = User::query()->create([
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'password' => $validated['password'],
            'role' => $validated['role'],
            'phone' => $validated['phone'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        $this->auditLogger->log(
            action: 'user.created',
            summary: sprintf('Created user %s (%s).', $user->name, $user->role->label()),
            auditable: $user,
            newValues: [
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role->value,
                'phone' => $user->phone,
                'is_active' => $user->is_active,
            ],
            request: $request,
        );

        return response()->json([
            'message' => 'User created.',
            'user' => UserResource::make($user)->resolve($request),
        ], 201);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['nullable', 'string', Password::min(8)],
            'role' => ['required', Rule::enum(UserRole::class)],
            'phone' => ['nullable', 'string', 'max:40'],
            'is_active' => ['required', 'boolean'],
        ]);

        /** @var User $actor */
        $actor = $request->user();

        if ($actor->id === $user->id && ! $validated['is_active']) {
            return response()->json([
                'message' => 'You cannot deactivate your own active account.',
            ], 422);
        }

        if ($actor->id === $user->id && $validated['role'] !== UserRole::Admin->value) {
            return response()->json([
                'message' => 'You cannot remove your own Administrator role.',
            ], 422);
        }

        $wasActiveAdmin = $user->role === UserRole::Admin && $user->is_active;
        $willBeActiveAdmin = $validated['role'] === UserRole::Admin->value && $validated['is_active'];

        if ($wasActiveAdmin && ! $willBeActiveAdmin) {
            $otherActiveAdmins = User::query()
                ->where('id', '!=', $user->id)
                ->where('role', UserRole::Admin->value)
                ->where('is_active', true)
                ->count();

            if ($otherActiveAdmins === 0) {
                return response()->json([
                    'message' => 'At least one active Administrator must remain in the system.',
                ], 422);
            }
        }

        $oldValues = [
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role?->value ?? (string) $user->role,
            'phone' => $user->phone,
            'is_active' => (bool) $user->is_active,
        ];

        $updates = [
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'role' => $validated['role'],
            'phone' => $validated['phone'] ?? null,
            'is_active' => $validated['is_active'],
        ];

        if (! empty($validated['password'])) {
            $updates['password'] = $validated['password'];
        }

        $user->update($updates);
        $user->refresh();

        if (! $user->is_active) {
            $user->tokens()->delete();
        }

        $newValues = [
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role->value,
            'phone' => $user->phone,
            'is_active' => (bool) $user->is_active,
        ];

        if (! empty($validated['password'])) {
            $newValues['password_changed'] = true;
        }

        $this->auditLogger->log(
            action: 'user.updated',
            summary: sprintf('Updated user %s (%s).', $user->name, $user->role->label()),
            auditable: $user,
            oldValues: $oldValues,
            newValues: $newValues,
            request: $request,
        );

        return response()->json([
            'message' => 'User updated.',
            'user' => UserResource::make($user)->resolve($request),
        ]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        if ($actor->id === $user->id) {
            return response()->json([
                'message' => 'You cannot delete your own active account.',
            ], 422);
        }

        if ($user->role === UserRole::Admin && $user->is_active) {
            $otherActiveAdmins = User::query()
                ->where('id', '!=', $user->id)
                ->where('role', UserRole::Admin->value)
                ->where('is_active', true)
                ->count();

            if ($otherActiveAdmins === 0) {
                return response()->json([
                    'message' => 'Cannot delete the sole active Administrator.',
                ], 422);
            }
        }

        if (Purchase::query()->where('received_by', $user->id)->exists()) {
            return response()->json([
                'message' => 'User has purchase history and cannot be deleted. Deactivate the account instead.',
            ], 422);
        }

        $snapshot = [
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role?->value ?? (string) $user->role,
        ];

        $user->tokens()->delete();
        $user->delete();

        $this->auditLogger->log(
            action: 'user.deleted',
            summary: sprintf('Deleted user %s (%s).', $snapshot['name'], $snapshot['email']),
            auditable: $user,
            oldValues: $snapshot,
            request: $request,
        );

        return response()->json([
            'message' => 'User deleted.',
        ]);
    }
}
