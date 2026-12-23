<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ParishEvent extends Model
{
    public const CATEGORIES = [
        'Sunday Mass Celebration',
        'Christmas Activity',
        'Holy Week Celebration',
        'Parish Fiesta',
        'Youth Gathering',
        'Religious Seminar',
        'Recollection',
        'Community Outreach',
        'Parish Meeting',
        'Ministry Activity',
        'Other',
    ];

    protected $fillable = [
        'title',
        'category',
        'description',
        'event_date',
        'start_time',
        'end_time',
        'location',
        'organizer_name',
        'participating_ministries',
        'audience_type',
        'target_audience',
        'image_path',
        'allow_registration',
        'max_participants',
        'is_public',
        'status',
        'created_by',
    ];

    protected $casts = [
        'event_date' => 'date:Y-m-d',
        'participating_ministries' => 'array',
        'allow_registration' => 'boolean',
        'max_participants' => 'integer',
        'is_public' => 'boolean',
    ];

    public function registrations()
    {
        return $this->hasMany(EventRegistration::class);
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
