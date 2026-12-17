<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SacramentalRecord extends Model
{
    public const TYPES = [
        'Baptism',
        'First Communion',
        'Confirmation',
        'Marriage',
    ];

    public const VERIFICATION_STATUSES = [
        'pending',
        'verified',
        'rejected',
    ];

    protected $fillable = [
        'parishioner_id',
        'sacrament_type',
        'sacrament_date',
        'church_parish',
        'certificate_number',
        'document_path',
        'document_name',
        'verification_status',
        'verified_by',
        'verified_at',
        'created_by',
        'notes',
    ];

    protected $casts = [
        'sacrament_date' => 'date:Y-m-d',
        'verified_at' => 'datetime',
    ];

    public function parishioner()
    {
        return $this->belongsTo(Parishioner::class, 'parishioner_id', 'id');
    }

    public function verifier()
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
