<?php

namespace App\Enums;

enum UserRole: string
{
    case Admin = 'admin';
    case Manager = 'manager';
    case Sales = 'sales';
    case Store = 'store';
    case Finance = 'finance';

    public function label(): string
    {
        return match ($this) {
            self::Admin => 'Administrator',
            self::Manager => 'Manager',
            self::Sales => 'Rental / Sales Staff',
            self::Store => 'Store Staff',
            self::Finance => 'Finance Staff',
        };
    }

    public function description(): string
    {
        return match ($this) {
            self::Admin => 'Manage company settings, users, permissions, catalogue, and rate rules.',
            self::Manager => 'Oversee orders, documents, due dates, sourcing, audit logs, and exceptions.',
            self::Sales => 'Register customers and job sites, prepare rental orders, and issue proforma invoices.',
            self::Store => 'Check stock, prepare packlists, dispatch materials, and record return inspections.',
            self::Finance => 'Issue final invoices, record payments, and monitor outstanding balances.',
        };
    }

    /**
     * @return list<string>
     */
    public function permissions(): array
    {
        return match ($this) {
            self::Admin => [
                'manage_users',
                'manage_company_settings',
                'view_audit_logs',
                'manage_catalogue',
                'manage_stock',
                'manage_customers',
                'manage_orders',
                'manage_dispatch',
                'manage_returns',
                'manage_invoices',
                'view_reports',
                'view_management_control',
            ],
            self::Manager => [
                'view_audit_logs',
                'manage_catalogue',
                'manage_stock',
                'manage_customers',
                'manage_orders',
                'manage_dispatch',
                'manage_returns',
                'manage_invoices',
                'view_reports',
                'view_management_control',
            ],
            self::Sales => [
                'view_catalogue',
                'view_stock',
                'manage_customers',
                'manage_orders',
                'view_reports',
            ],
            self::Store => [
                'manage_catalogue',
                'manage_stock',
                'view_orders',
                'manage_dispatch',
                'manage_returns',
            ],
            self::Finance => [
                'view_orders',
                'manage_invoices',
                'view_reports',
            ],
        };
    }

    /**
     * @return list<array{value: string, label: string, description: string, permissions: list<string>}>
     */
    public static function options(): array
    {
        return array_map(
            fn (self $role) => [
                'value' => $role->value,
                'label' => $role->label(),
                'description' => $role->description(),
                'permissions' => $role->permissions(),
            ],
            self::cases(),
        );
    }
}
