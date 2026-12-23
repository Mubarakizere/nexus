<?php

namespace App\Enums;

enum RentalOrderStatus: string
{
    case Draft = 'draft';
    case Confirmed = 'confirmed';
    case Dispatched = 'dispatched';
    case PartiallyReturned = 'partially_returned';
    case Returned = 'returned';
    case Closed = 'closed';
    case Cancelled = 'cancelled';

    public function label(): string
    {
        return match ($this) {
            self::Draft => 'Draft',
            self::Confirmed => 'Confirmed',
            self::Dispatched => 'Dispatched',
            self::PartiallyReturned => 'Partially Returned',
            self::Returned => 'Returned',
            self::Closed => 'Closed',
            self::Cancelled => 'Cancelled',
        };
    }

    public function reservesStock(): bool
    {
        return in_array($this, [
            self::Confirmed,
            self::Dispatched,
            self::PartiallyReturned,
        ], true);
    }

    public function isEditable(): bool
    {
        return in_array($this, [self::Draft, self::Confirmed], true);
    }

    /**
     * @return list<array{value: string, label: string}>
     */
    public static function options(): array
    {
        return array_map(
            fn (self $status) => [
                'value' => $status->value,
                'label' => $status->label(),
            ],
            self::cases(),
        );
    }
}
