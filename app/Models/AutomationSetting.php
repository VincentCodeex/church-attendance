<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AutomationSetting extends Model
{
    use HasFactory;

    protected $table = 'automation_settings';

    protected $fillable = [
        'daily_report_enabled',
        'daily_report_time',
        'weekly_report_enabled',
        'weekly_report_day',
        'weekly_report_time',
        'monthly_report_enabled',
        'monthly_report_day',
        'monthly_report_time',
        'activity_reminders_enabled',
        'activity_reminder_hours_before',
        'activity_reminder_time',
        'safe_testing_mode',
        'test_email_recipient',
        'last_daily_run_at',
        'last_weekly_run_at',
        'last_monthly_run_at',
        'last_reminder_run_at',
    ];

    protected $casts = [
        'daily_report_enabled' => 'boolean',
        'weekly_report_enabled' => 'boolean',
        'weekly_report_day' => 'integer',
        'monthly_report_enabled' => 'boolean',
        'monthly_report_day' => 'integer',
        'activity_reminders_enabled' => 'boolean',
        'activity_reminder_hours_before' => 'integer',
        'safe_testing_mode' => 'boolean',
        'last_daily_run_at' => 'datetime',
        'last_weekly_run_at' => 'datetime',
        'last_monthly_run_at' => 'datetime',
        'last_reminder_run_at' => 'datetime',
    ];

    /**
     * Get or create the singleton settings instance
     */
    public static function instance(): self
    {
        $setting = static::first();
        if (! $setting) {
            $setting = static::create([
                'daily_report_enabled' => true,
                'daily_report_time' => '21:00',
                'weekly_report_enabled' => true,
                'weekly_report_day' => 1,
                'weekly_report_time' => '08:00',
                'monthly_report_enabled' => true,
                'monthly_report_day' => 1,
                'monthly_report_time' => '08:00',
                'activity_reminders_enabled' => true,
                'activity_reminder_hours_before' => 24,
                'activity_reminder_time' => '07:00',
                'safe_testing_mode' => false,
                'test_email_recipient' => config('mail.from.address', 'fr.larry@fatimaparish.ph'),
            ]);
        }

        return $setting;
    }
}
