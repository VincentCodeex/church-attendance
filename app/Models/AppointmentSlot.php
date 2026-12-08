<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AppointmentSlot extends Model
{
    protected $fillable = [
        'day_of_week',
        'specific_date',
        'start_time',
        'end_time',
        'max_bookings',
        'is_blocked',
        'notes',
    ];

    protected $casts = [
        'day_of_week' => 'integer',
        'specific_date' => 'date:Y-m-d',
        'max_bookings' => 'integer',
        'is_blocked' => 'boolean',
    ];
}
