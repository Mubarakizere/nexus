<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\CompanySetting;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $settings = CompanySetting::current();

        $staffAccounts = [
            [
                'name' => 'NEXUS Administrator',
                'email' => 'admin@nexus.local',
                'role' => UserRole::Admin,
                'phone' => '+250 788 000 001',
            ],
            [
                'name' => 'Operations Manager',
                'email' => 'manager@nexus.local',
                'role' => UserRole::Manager,
                'phone' => '+250 788 000 002',
            ],
            [
                'name' => 'Rental & Sales Officer',
                'email' => 'sales@nexus.local',
                'role' => UserRole::Sales,
                'phone' => '+250 788 000 003',
            ],
            [
                'name' => 'Yard & Store Keeper',
                'email' => 'store@nexus.local',
                'role' => UserRole::Store,
                'phone' => '+250 788 000 004',
            ],
            [
                'name' => 'Finance Controller',
                'email' => 'finance@nexus.local',
                'role' => UserRole::Finance,
                'phone' => '+250 788 000 005',
            ],
        ];

        $admin = null;

        foreach ($staffAccounts as $account) {
            $user = User::query()->updateOrCreate(
                ['email' => $account['email']],
                [
                    'name' => $account['name'],
                    'password' => Hash::make('Nexus@2026'),
                    'role' => $account['role'],
                    'phone' => $account['phone'],
                    'is_active' => true,
                    'email_verified_at' => now(),
                ]
            );

            if ($account['role'] === UserRole::Admin) {
                $admin = $user;
            }
        }

        if ($admin && ! $settings->updated_by) {
            $settings->update(['updated_by' => $admin->id]);
        }
    }
}
