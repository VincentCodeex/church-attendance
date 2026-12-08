<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AppointmentType extends Model
{
    protected $fillable = [
        'name',
        'slug',
        'description',
        'duration_minutes',
        'daily_limit',
        'requires_document',
        'required_documents_note',
        'is_active',
    ];

    protected $casts = [
        'duration_minutes' => 'integer',
        'daily_limit' => 'integer',
        'requires_document' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function appointments()
    {
        return $this->hasMany(Appointment::class);
    }
}
