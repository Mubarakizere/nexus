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
    case RentalReturnGood = 'rental_return_good';
    case RentalReturnDamaged = 'rental_return_damaged';
    case RentalReturnUnderRepair = 'rental_return_under_repair';
    case RentalReturnLost = 'rental_return_lost';
    case SupplierReturn = 'supplier_return';

    public function label(): string
    {
        return match ($this) {
            self::OpeningStock => 'Opening Stock',
            self::PurchaseIn => 'Purchase Received',
            self::ConditionAdjustment => 'Condition Adjustment',
            self::TransferOut => 'Yard Transfer Out',
            self::TransferIn => 'Yard Transfer In',
            self::RentalDispatchOut => 'Rental Dispatched',
            self::RentalReturnGood => 'Returned to Yard (Good)',
            self::RentalReturnDamaged => 'Returned Damaged',
            self::RentalReturnUnderRepair => 'Returned Under Repair',
            self::RentalReturnLost => 'Lost / Missing on Return',
            self::SupplierReturn => 'Returned to Supplier',
        };
    }
}
