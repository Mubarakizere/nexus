<?php

namespace App\Models;

use App\Enums\NotificationCategory;
use App\Enums\NotificationSeverity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SystemNotification extends Model
{
    protected $fillable = [
        'user_id',
        'target_role',
        'category',
        'severity',
        'title',
        'message',
        'entity_type',
        'entity_id',
        'action_href',
        'dedupe_key',
        'read_at',
        'metadata',
    ];

    protected function casts(): array
    {
        return [
            'category' => NotificationCategory::class,
            'severity' => NotificationSeverity::class,
            'entity_id' => 'integer',
            'read_at' => 'datetime',
            'metadata' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
