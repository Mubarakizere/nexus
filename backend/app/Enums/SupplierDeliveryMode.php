<?php

namespace App\Enums;

enum SupplierDeliveryMode: string
{
    case ViaNexus = 'via_nexus';
    case DirectToSite = 'direct_to_site';

    public function label(): string
    {
        return match ($this) {
            self::ViaNexus => 'Via NEXUS Yard',
            self::DirectToSite => 'Direct to Job Site',
        };
    }
}
