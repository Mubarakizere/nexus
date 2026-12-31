<?php

namespace App\Enums;

enum NotificationCategory: string
{
    case CustomerReturn = 'customer_return';
    case SupplierReturn = 'supplier_return';
    case InvoiceDue = 'invoice_due';
    case LowStock = 'low_stock';
    case DamageLoss = 'damage_loss';
    case SupplierPayable = 'supplier_payable';

    public function label(): string
    {
        return match ($this) {
            self::CustomerReturn => 'Customer Return',
            self::SupplierReturn => 'Supplier Deadline',
            self::InvoiceDue => 'Invoice Payment',
            self::LowStock => 'Low Stock',
            self::DamageLoss => 'Damage / Loss',
            self::SupplierPayable => 'Supplier Payable',
        };
    }

    /**
     * @return list<array{value: string, label: string}>
     */
    public static function options(): array
    {
        return array_map(
            fn (self $case) => ['value' => $case->value, 'label' => $case->label()],
            self::cases(),
        );
    }
}
