<?php

namespace App\Enums;

enum AllocationSourceType: string
{
    case Owned = 'owned';
    case Supplier = 'supplier';

    public function label(): string
    {
        return match ($this) {
            self::Owned => 'NEXUS Owned',
            self::Supplier => 'Supplier Rented',
        };
    }
}
