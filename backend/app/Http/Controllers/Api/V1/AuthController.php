<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\CompanySetting;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::query()
            ->where('email', strtolower(trim($credentials['email'])))
            ->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            return response()->json([
                'message' => 'Invalid email or password.',
            ], 422);
        }

        if (! $user->is_active) {
            return response()->json([
                'message' => 'Your account is inactive. Please contact an administrator.',
            ], 403);
        }

        $user->forceFill(['last_login_at' => now()])->save();

        $token = $user->createToken('nexus-web')->plainTextToken;

        $this->auditLogger->log(
            action: 'auth.login',
            summary: sprintf('%s signed in.', $user->name),
            auditable: $user,
            actor: $user,
            request: $request,
        );

        return response()->json([
            'token' => $token,
            'user' => UserResource::make($user)->resolve($request),
            'company_settings' => CompanySetting::current(),
            'roles' => UserRole::options(),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return response()->json([
            'user' => UserResource::make($user)->resolve($request),
            'company_settings' => CompanySetting::current(),
            'roles' => UserRole::options(),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        $this->auditLogger->log(
            action: 'auth.logout',
            summary: sprintf('%s signed out.', $user->name),
            auditable: $user,
            actor: $user,
            request: $request,
        );

        $user->currentAccessToken()?->delete();

        return response()->json([
            'message' => 'Signed out successfully.',
        ]);
    }
}
