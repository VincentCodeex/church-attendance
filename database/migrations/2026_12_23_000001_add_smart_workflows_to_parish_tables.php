<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Safe, incremental, backward-compatible migration for Smart Workflows:
     * - Parish Priest & Appointment Personnel designation on existing Super Admin / Staff users
     * - Public Bulletin vs Targeted Announcement distinction, multi-audience JSON, editor/publisher tracking
     * - Appointment purpose, location, assigned personnel (Parish Priest / Staff)
     * - Parish Event cover image & audience targeting
     */
    public function up(): void
    {
        // 1. User appointment personnel & Parish Priest designation (no new role created!)
        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'is_parish_priest')) {
                $table->boolean('is_parish_priest')->default(false)->index();
            }
            if (! Schema::hasColumn('users', 'can_handle_appointments')) {
                $table->boolean('can_handle_appointments')->default(false)->index();
            }
        });

        // Backfill: Designate Fr. Larry (or existing Fr.* Super Admin) as Parish Priest, and existing Staff as appointment personnel
        DB::table('users')
            ->where(function ($q) {
                $q->where('email', 'fr.larry@fatimaparish.ph')
                    ->orWhere(function ($sq) {
                        $sq->where('role', 'super_admin')->where('name', 'like', 'Fr.%');
                    });
            })
            ->update([
                'is_parish_priest' => true,
                'can_handle_appointments' => true,
            ]);

        DB::table('users')
            ->where('role', 'staff')
            ->update(['can_handle_appointments' => true]);

        // 2. Smart Announcements (Public Bulletin vs Targeted, multi-audience, audit trail)
        Schema::table('announcements', function (Blueprint $table) {
            if (! Schema::hasColumn('announcements', 'publication_type')) {
                $table->string('publication_type', 30)->default('targeted')->index();
            }
            if (! Schema::hasColumn('announcements', 'target_audiences')) {
                $table->json('target_audiences')->nullable();
            }
            if (! Schema::hasColumn('announcements', 'updated_by')) {
                $table->unsignedBigInteger('updated_by')->nullable();
            }
            if (! Schema::hasColumn('announcements', 'updated_by_name')) {
                $table->string('updated_by_name')->nullable();
            }
            if (! Schema::hasColumn('announcements', 'published_by')) {
                $table->unsignedBigInteger('published_by')->nullable();
            }
            if (! Schema::hasColumn('announcements', 'published_by_name')) {
                $table->string('published_by_name')->nullable();
            }
        });

        // Backfill existing public announcements as public_bulletin
        DB::table('announcements')
            ->where('is_public', true)
            ->where('publication_type', 'targeted')
            ->update(['publication_type' => 'public_bulletin']);

        // 3. Smart Appointments (Purpose, Location, Assigned Personnel / Parish Priest)
        Schema::table('appointments', function (Blueprint $table) {
            if (! Schema::hasColumn('appointments', 'purpose')) {
                $table->string('purpose', 255)->nullable();
            }
            if (! Schema::hasColumn('appointments', 'location')) {
                $table->string('location', 255)->nullable();
            }
            if (! Schema::hasColumn('appointments', 'assigned_personnel_id')) {
                $table->unsignedBigInteger('assigned_personnel_id')->nullable()->index();
            }
            if (! Schema::hasColumn('appointments', 'assigned_at')) {
                $table->timestamp('assigned_at')->nullable();
            }
        });

        // 4. Smart Parish Events (Cover image & audience targeting)
        Schema::table('parish_events', function (Blueprint $table) {
            if (! Schema::hasColumn('parish_events', 'image_path')) {
                $table->string('image_path')->nullable();
            }
            if (! Schema::hasColumn('parish_events', 'audience_type')) {
                $table->string('audience_type', 40)->default('all')->index();
            }
            if (! Schema::hasColumn('parish_events', 'target_audience')) {
                $table->string('target_audience', 150)->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('parish_events', function (Blueprint $table) {
            foreach (['image_path', 'audience_type', 'target_audience'] as $col) {
                if (Schema::hasColumn('parish_events', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('appointments', function (Blueprint $table) {
            foreach (['purpose', 'location', 'assigned_personnel_id', 'assigned_at'] as $col) {
                if (Schema::hasColumn('appointments', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('announcements', function (Blueprint $table) {
            foreach (['publication_type', 'target_audiences', 'updated_by', 'updated_by_name', 'published_by', 'published_by_name'] as $col) {
                if (Schema::hasColumn('announcements', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::table('users', function (Blueprint $table) {
            foreach (['is_parish_priest', 'can_handle_appointments'] as $col) {
                if (Schema::hasColumn('users', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
