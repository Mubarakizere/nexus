<?php

namespace App\Enums;

enum StockMovementType: string
{
    case OpeningStock = 'opening_stock';
    case PurchaseIn = 'purchase_in';
    case ConditionAdjustment = 'condition_adjustment';
    case TransferOut = 'transfer_out';
    case TransferIn = 'transfer_in';
    case RentalDispatchOut = 'rental_dispatch_out';

    public function label(): string
    {
        return match ($this) {
            self::OpeningStock => 'Opening Stock',
            self::PurchaseIn => 'Purchase Received',
            self::ConditionAdjustment => 'Condition Adjustment',
            self::TransferOut => 'Yard Transfer Out',
            self::TransferIn => 'Yard Transfer In',
            self::RentalDispatchOut => 'Rental Dispatched',
        };
    }
}
