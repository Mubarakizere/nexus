<?php

namespace App\Enums;

enum StockCondition: string
{
    case Available = 'available';
    case Damaged = 'damaged';
    case UnderRepair = 'under_repair';
    case Lost = 'lost';

    public function label(): string
    {
        return match ($this) {
            self::Available => 'Available',
            self::Damaged => 'Damaged',
            self::UnderRepair => 'Under Repair',
            self::Lost => 'Lost',
        };
    }

    public function column(): string
    {
        return match ($this) {
            self::Available => 'available_qty',
            self::Damaged => 'damaged_qty',
            self::UnderRepair => 'under_repair_qty',
            self::Lost => 'lost_qty',
        };
    }
}
