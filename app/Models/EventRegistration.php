<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EventRegistration extends Model
{
    protected $fillable = [
        'parish_event_id',
        'parishioner_id',
        'user_id',
        'participant_name',
        'participant_email',
        'participant_phone',
        'status',
        'notes',
    ];

    public function event()
    {
        return $this->belongsTo(ParishEvent::class, 'parish_event_id');
    }

    public function parishioner()
    {
        return $this->belongsTo(Parishioner::class, 'parishioner_id', 'id');
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
