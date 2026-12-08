<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Household extends Model
{
    protected $fillable = [
        'household_code',
        'family_name',
        'representative_parishioner_id',
        'address',
        'barangay',
        'zone',
        'gkk',
        'contact_number',
        'notes',
        'is_active',
    ];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public function members()
    {
        return $this->hasMany(Parishioner::class, 'household_id');
    }

    public function representative()
    {
        return $this->belongsTo(Parishioner::class, 'representative_parishioner_id', 'id');
    }
}
