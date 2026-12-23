<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Appointment extends Model
{
    public const STATUSES = [
        'pending',
        'under_review',
        'approved',
        'rejected',
        'rescheduled',
        'completed',
        'cancelled',
    ];

    protected $fillable = [
        'reference_code',
        'appointment_type_id',
        'parishioner_id',
        'user_id',
        'requester_name',
        'requester_email',
        'requester_phone',
        'appointment_date',
        'start_time',
        'end_time',
        'purpose',
        'location',
        'details',
        'document_path',
        'document_name',
        'status',
        'suggested_date',
        'suggested_time',
        'admin_notes',
        'reviewed_by',
        'assigned_staff_id',
        'assigned_personnel_id',
        'assigned_at',
        'reviewed_at',
    ];

    protected $casts = [
        'appointment_date' => 'date:Y-m-d',
        'suggested_date' => 'date:Y-m-d',
        'assigned_at' => 'datetime',
        'reviewed_at' => 'datetime',
    ];

    public function appointmentType()
    {
        return $this->belongsTo(AppointmentType::class);
    }

    public function parishioner()
    {
        return $this->belongsTo(Parishioner::class, 'parishioner_id', 'id');
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function reviewer()
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function assignedStaff()
    {
        return $this->belongsTo(User::class, 'assigned_staff_id');
    }

    public function assignedPersonnel()
    {
        return $this->belongsTo(User::class, 'assigned_personnel_id');
    }
}
