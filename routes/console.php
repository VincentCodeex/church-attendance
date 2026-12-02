<?php

use App\Models\AutomationSetting;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Schema;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

/*
|--------------------------------------------------------------------------
| Church Attendance Automation Task Scheduling
|--------------------------------------------------------------------------
| Configurable automated tasks running in Asia/Manila timezone.
| Duplicate task execution is prevented using withoutOverlapping().
*/
try {
    if (Schema::hasTable('automation_settings')) {
        $settings = AutomationSetting::instance();
        $tz = 'Asia/Manila';

        // 1. Daily Attendance Summary & Email Reports
        if ($settings->daily_report_enabled) {
            $dailyTime = ! empty($settings->daily_report_time) ? $settings->daily_report_time : '21:00';
            Schedule::command('attendance:daily-summary')
                ->dailyAt($dailyTime)
                ->timezone($tz)
                ->withoutOverlapping(60)
                ->onOneServer()
                ->runInBackground();
        }

        // 2. Weekly Pastoral Attendance Bulletin & Ministry Comparison
        if ($settings->weekly_report_enabled) {
            $weeklyDay = (int) ($settings->weekly_report_day ?: 1);
            $weeklyTime = ! empty($settings->weekly_report_time) ? $settings->weekly_report_time : '08:00';
            Schedule::command('attendance:weekly-summary')
                ->weeklyOn($weeklyDay, $weeklyTime)
                ->timezone($tz)
                ->withoutOverlapping(60)
                ->onOneServer()
                ->runInBackground();
        }

        // 3. Monthly Comprehensive Attendance Audit & Performance Rankings
        if ($settings->monthly_report_enabled) {
            $monthlyDay = (int) ($settings->monthly_report_day ?: 1);
            $monthlyTime = ! empty($settings->monthly_report_time) ? $settings->monthly_report_time : '08:00';
            Schedule::command('attendance:monthly-summary')
                ->monthlyOn($monthlyDay, $monthlyTime)
                ->timezone($tz)
                ->withoutOverlapping(60)
                ->onOneServer()
                ->runInBackground();
        }

        // 4. Church Activity & Upcoming Liturgical Duty Reminders
        if ($settings->activity_reminders_enabled) {
            $reminderTime = ! empty($settings->activity_reminder_time) ? $settings->activity_reminder_time : '07:00';
            Schedule::command('attendance:activity-reminders')
                ->dailyAt($reminderTime)
                ->timezone($tz)
                ->withoutOverlapping(60)
                ->onOneServer()
                ->runInBackground();
        }
    }
} catch (Throwable $e) {
    Log::warning('Task scheduler settings initialization deferred: '.$e->getMessage());
}
