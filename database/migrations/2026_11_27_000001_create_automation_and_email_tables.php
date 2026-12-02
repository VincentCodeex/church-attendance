<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // 1. Automation Settings Table
        Schema::create('automation_settings', function (Blueprint $table) {
            $table->id();
            $table->boolean('daily_report_enabled')->default(true);
            $table->string('daily_report_time')->default('21:00'); // 9:00 PM Asia/Manila
            $table->boolean('weekly_report_enabled')->default(true);
            $table->unsignedTinyInteger('weekly_report_day')->default(1); // 1 = Monday
            $table->string('weekly_report_time')->default('08:00'); // 8:00 AM Asia/Manila
            $table->boolean('monthly_report_enabled')->default(true);
            $table->unsignedTinyInteger('monthly_report_day')->default(1); // 1st of month
            $table->string('monthly_report_time')->default('08:00'); // 8:00 AM Asia/Manila
            $table->boolean('activity_reminders_enabled')->default(true);
            $table->unsignedInteger('activity_reminder_hours_before')->default(24);
            $table->string('activity_reminder_time')->default('07:00'); // 7:00 AM Asia/Manila
            $table->boolean('safe_testing_mode')->default(false);
            $table->string('test_email_recipient')->nullable();
            $table->timestamp('last_daily_run_at')->nullable();
            $table->timestamp('last_weekly_run_at')->nullable();
            $table->timestamp('last_monthly_run_at')->nullable();
            $table->timestamp('last_reminder_run_at')->nullable();
            $table->timestamps();
        });

        // 2. Automation Recipients Table
        Schema::create('automation_recipients', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('name');
            $table->string('email');
            $table->string('role_type'); // super_admin, admin, coordinator, ministry_leader, staff
            $table->string('ministry')->default('All'); // 'All' or specific ministry name
            $table->boolean('receive_daily')->default(true);
            $table->boolean('receive_weekly')->default(true);
            $table->boolean('receive_monthly')->default(true);
            $table->boolean('receive_reminders')->default(true);
            $table->boolean('receive_admin_alerts')->default(true);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['email', 'is_active']);
            $table->index(['ministry', 'is_active']);
        });

        // 3. Email History / Logs Table
        Schema::create('email_logs', function (Blueprint $table) {
            $table->id();
            $table->string('recipient_email');
            $table->string('recipient_name')->nullable();
            $table->string('subject');
            $table->string('email_type'); // daily_report, weekly_report, monthly_report, activity_reminder, admin_notification, test_email
            $table->string('ministry')->nullable();
            $table->string('status')->default('queued'); // queued, sent, failed
            $table->text('error_message')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();

            $table->index(['recipient_email', 'status']);
            $table->index(['email_type', 'created_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('email_logs');
        Schema::dropIfExists('automation_recipients');
        Schema::dropIfExists('automation_settings');
    }
};
