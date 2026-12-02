<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AutomationRecipient extends Model
{
    use HasFactory;

    protected $table = 'automation_recipients';

    protected $fillable = [
        'user_id',
        'name',
        'email',
        'role_type',
        'ministry',
        'receive_daily',
        'receive_weekly',
        'receive_monthly',
        'receive_reminders',
        'receive_admin_alerts',
        'is_active',
    ];

    protected $casts = [
        'receive_daily' => 'boolean',
        'receive_weekly' => 'boolean',
        'receive_monthly' => 'boolean',
        'receive_reminders' => 'boolean',
        'receive_admin_alerts' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function user()
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function scopeActive($query)
    {
        return $query->where('is_active', true);
    }

    public function scopeSubscribedDaily($query)
    {
        return $query->active()->where('receive_daily', true);
    }

    public function scopeSubscribedWeekly($query)
    {
        return $query->active()->where('receive_weekly', true);
    }

    public function scopeSubscribedMonthly($query)
    {
        return $query->active()->where('receive_monthly', true);
    }

    public function scopeSubscribedReminders($query)
    {
        return $query->active()->where('receive_reminders', true);
    }
}
