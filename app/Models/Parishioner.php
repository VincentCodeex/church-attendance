<?php

namespace App\Models;

use App\Support\ParishionerNameFormatter;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Parishioner extends Model
{
    use HasFactory;

    protected $table = 'parishioners';

    protected $keyType = 'string';

    public $incrementing = false;

    protected $fillable = [
        'id',
        'member_id',
        'qr_token',
        'name',
        'first_name',
        'middle_name',
        'last_name',
        'name_extension',
        'preferred_name',
        'pin',
        'zone',
        'gkk',
        'ministry',
        'email',
        'email_verified_at',
        'email_verification_status',
        'email_verification_sent_at',
        'email_delivery_failed_at',
        'email_delivery_error',
        'email_verified_address',
        'email_verification_token',
        'phone',
        'alternative_phone',
        'emergency_contact_name',
        'emergency_contact_phone',
        'emergency_contact_relationship',
        'avatar_url',
        'date_of_birth',
        'gender',
        'address',
        'house_number',
        'street',
        'purok_subdivision',
        'barangay',
        'municipality_city',
        'province',
        'region',
        'zip_code',
        'civil_status',
        'nationality',
        'place_of_birth',
        'occupation',
        'previous_parish',
        'membership_status',
        'household_id',
        'household_role',
        'privacy_consent_at',
        'is_active',
        'merged_into_id',
        'join_date',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'join_date' => 'date:Y-m-d',
        'date_of_birth' => 'date:Y-m-d',
        'email_verified_at' => 'datetime',
        'email_verification_sent_at' => 'datetime',
        'email_delivery_failed_at' => 'datetime',
        'privacy_consent_at' => 'datetime',
    ];

    public function isEmailVerified(): bool
    {
        return $this->email_verification_status === 'verified' && ! empty($this->email_verified_at);
    }

    public function isVerificationPending(): bool
    {
        return $this->email_verification_status === 'pending';
    }

    public function hasDeliveryFailed(): bool
    {
        return $this->email_verification_status === 'delivery_failed';
    }

    public function attendances()
    {
        return $this->hasMany(AttendanceRecord::class, 'parishioner_id');
    }

    public function slotAssignments()
    {
        return $this->hasMany(MassSlotAssignment::class, 'parishioner_id');
    }

    public function household()
    {
        return $this->belongsTo(Household::class, 'household_id');
    }

    public function ministries()
    {
        return $this->belongsToMany(Ministry::class, 'ministry_parishioner', 'parishioner_id', 'ministry_id')
            ->withPivot(['role_in_ministry', 'is_primary', 'joined_at'])
            ->withTimestamps();
    }

    public function appointments()
    {
        return $this->hasMany(Appointment::class, 'parishioner_id', 'id');
    }

    protected static function booted(): void
    {
        static::creating(function (self $model) {
            if (empty($model->qr_token)) {
                $token = ParishionerNameFormatter::generateQrToken();
                while (self::where('qr_token', $token)->exists()) {
                    $token = ParishionerNameFormatter::generateQrToken();
                }
                $model->qr_token = $token;
            }
        });
    }

    public function getAgeAttribute(): ?int
    {
        return $this->date_of_birth ? $this->date_of_birth->age : null;
    }

    public function sacramentalRecords()
    {
        return $this->hasMany(SacramentalRecord::class, 'parishioner_id', 'id')->orderBy('sacrament_date');
    }

    public function eventRegistrations()
    {
        return $this->hasMany(EventRegistration::class, 'parishioner_id', 'id');
    }
}
