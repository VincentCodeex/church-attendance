<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Ministry extends Model
{
    protected $fillable = [
        'name',
        'slug',
        'description',
        'coordinator_parishioner_id',
        'coordinator_name',
        'meeting_schedule',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public function coordinator()
    {
        return $this->belongsTo(Parishioner::class, 'coordinator_parishioner_id', 'id');
    }

    public function parishioners()
    {
        return $this->belongsToMany(Parishioner::class, 'ministry_parishioner', 'ministry_id', 'parishioner_id')
            ->withPivot(['role_in_ministry', 'is_primary', 'joined_at'])
            ->withTimestamps();
    }
}
