<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Fully portable across PostgreSQL (Render), MySQL (Local Herd), and SQLite (Tests).
     */
    public function up(): void
    {
        // 1. Households & Family Management
        if (! Schema::hasTable('households')) {
            Schema::create('households', function (Blueprint $table) {
                $table->id();
                $table->string('household_code', 40)->unique();
                $table->string('family_name');
                $table->string('representative_parishioner_id')->nullable()->index();
                $table->text('address')->nullable();
                $table->string('barangay', 120)->nullable()->index();
                $table->string('zone', 50)->nullable()->index();
                $table->string('gkk')->nullable();
                $table->string('contact_number', 30)->nullable();
                $table->text('notes')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        // 2. Extend existing parishioners table with comprehensive community fields
        Schema::table('parishioners', function (Blueprint $table) {
            if (! Schema::hasColumn('parishioners', 'date_of_birth')) {
                $table->date('date_of_birth')->nullable();
            }
            if (! Schema::hasColumn('parishioners', 'gender')) {
                $table->string('gender', 30)->nullable();
            }
            if (! Schema::hasColumn('parishioners', 'address')) {
                $table->text('address')->nullable();
            }
            if (! Schema::hasColumn('parishioners', 'barangay')) {
                $table->string('barangay', 120)->nullable()->index();
            }
            if (! Schema::hasColumn('parishioners', 'civil_status')) {
                $table->string('civil_status', 30)->nullable();
            }
            if (! Schema::hasColumn('parishioners', 'membership_status')) {
                $table->string('membership_status', 30)->default('Active')->index();
            }
            if (! Schema::hasColumn('parishioners', 'household_id')) {
                $table->unsignedBigInteger('household_id')->nullable()->index();
            }
            if (! Schema::hasColumn('parishioners', 'household_role')) {
                $table->string('household_role', 50)->nullable();
            }
            if (! Schema::hasColumn('parishioners', 'privacy_consent_at')) {
                $table->timestamp('privacy_consent_at')->nullable();
            }
        });

        // 3. Ministries & Multi-Ministry Membership (Parishioner can have 0, 1, or many ministries)
        if (! Schema::hasTable('ministries')) {
            Schema::create('ministries', function (Blueprint $table) {
                $table->id();
                $table->string('name')->unique();
                $table->string('slug')->unique();
                $table->text('description')->nullable();
                $table->string('coordinator_parishioner_id')->nullable()->index();
                $table->string('coordinator_name')->nullable();
                $table->string('meeting_schedule')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('ministry_parishioner')) {
            Schema::create('ministry_parishioner', function (Blueprint $table) {
                $table->id();
                $table->foreignId('ministry_id')->constrained('ministries')->cascadeOnDelete();
                $table->string('parishioner_id');
                $table->string('role_in_ministry', 60)->default('Member');
                $table->boolean('is_primary')->default(false);
                $table->date('joined_at')->nullable();
                $table->timestamps();

                $table->foreign('parishioner_id')->references('id')->on('parishioners')->cascadeOnDelete();
                $table->unique(['ministry_id', 'parishioner_id']);
            });
        }

        // 4. Parish Announcement & Information Center
        if (! Schema::hasTable('announcements')) {
            Schema::create('announcements', function (Blueprint $table) {
                $table->id();
                $table->string('title');
                $table->string('category', 80)->index();
                $table->text('content');
                $table->string('excerpt', 400)->nullable();
                $table->string('image_path')->nullable();
                $table->string('attachment_path')->nullable();
                $table->string('attachment_name')->nullable();
                $table->string('status', 30)->default('published')->index(); // draft, scheduled, published, archived
                $table->boolean('is_urgent')->default(false)->index();
                $table->boolean('is_public')->default(true)->index();
                $table->string('audience_type', 30)->default('all'); // all, barangay, ministry, zone
                $table->string('target_audience')->nullable();
                $table->timestamp('published_at')->nullable()->index();
                $table->timestamp('expires_at')->nullable()->index();
                $table->foreignId('author_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('author_name')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('announcement_reads')) {
            Schema::create('announcement_reads', function (Blueprint $table) {
                $table->id();
                $table->foreignId('announcement_id')->constrained('announcements')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->timestamp('read_at');
                $table->timestamps();

                $table->unique(['announcement_id', 'user_id']);
            });
        }

        // 5. Parish Appointment Management
        if (! Schema::hasTable('appointment_types')) {
            Schema::create('appointment_types', function (Blueprint $table) {
                $table->id();
                $table->string('name');
                $table->string('slug')->unique();
                $table->text('description')->nullable();
                $table->unsignedInteger('duration_minutes')->default(30);
                $table->unsignedInteger('daily_limit')->default(5);
                $table->boolean('requires_document')->default(false);
                $table->text('required_documents_note')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('appointment_slots')) {
            Schema::create('appointment_slots', function (Blueprint $table) {
                $table->id();
                $table->unsignedTinyInteger('day_of_week')->nullable(); // 0=Sun..6=Sat
                $table->date('specific_date')->nullable()->index();
                $table->string('start_time', 10); // HH:MM
                $table->string('end_time', 10);   // HH:MM
                $table->unsignedInteger('max_bookings')->default(1);
                $table->boolean('is_blocked')->default(false);
                $table->string('notes')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('appointments')) {
            Schema::create('appointments', function (Blueprint $table) {
                $table->id();
                $table->string('reference_code', 40)->unique();
                $table->foreignId('appointment_type_id')->constrained('appointment_types')->cascadeOnDelete();
                $table->string('parishioner_id')->nullable()->index();
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('requester_name');
                $table->string('requester_email')->nullable();
                $table->string('requester_phone', 30)->nullable();
                $table->date('appointment_date')->index();
                $table->string('start_time', 10);
                $table->string('end_time', 10)->nullable();
                $table->text('details')->nullable();
                $table->string('document_path')->nullable();
                $table->string('document_name')->nullable();
                $table->string('status', 30)->default('pending')->index(); // pending, approved, rejected, rescheduled, completed, cancelled
                $table->date('suggested_date')->nullable();
                $table->string('suggested_time', 10)->nullable();
                $table->text('admin_notes')->nullable();
                $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('reviewed_at')->nullable();
                $table->timestamps();

                $table->index(['appointment_date', 'start_time', 'status']);
            });
        }

        // 6. Parish Events & Registrations (complements existing mass_celebrations)
        if (! Schema::hasTable('parish_events')) {
            Schema::create('parish_events', function (Blueprint $table) {
                $table->id();
                $table->string('title');
                $table->string('category', 80)->index();
                $table->text('description')->nullable();
                $table->date('event_date')->index();
                $table->string('start_time', 20);
                $table->string('end_time', 20)->nullable();
                $table->string('location')->default('Our Lady of Fatima Parish Church');
                $table->string('organizer_name')->nullable();
                $table->json('participating_ministries')->nullable();
                $table->boolean('allow_registration')->default(true);
                $table->unsignedInteger('max_participants')->nullable();
                $table->boolean('is_public')->default(true)->index();
                $table->string('status', 30)->default('upcoming')->index(); // upcoming, ongoing, completed, cancelled
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('event_registrations')) {
            Schema::create('event_registrations', function (Blueprint $table) {
                $table->id();
                $table->foreignId('parish_event_id')->constrained('parish_events')->cascadeOnDelete();
                $table->string('parishioner_id')->nullable()->index();
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('participant_name');
                $table->string('participant_email')->nullable();
                $table->string('participant_phone', 30)->nullable();
                $table->string('status', 30)->default('registered'); // registered, attended, cancelled
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->index(['parish_event_id', 'user_id']);
            });
        }

        // 7. Enhance existing notifications table for per-user targeting & channels
        Schema::table('notifications', function (Blueprint $table) {
            if (! Schema::hasColumn('notifications', 'user_id')) {
                $table->unsignedBigInteger('user_id')->nullable()->index();
            }
            if (! Schema::hasColumn('notifications', 'category')) {
                $table->string('category', 50)->default('system')->index();
            }
            if (! Schema::hasColumn('notifications', 'channel')) {
                $table->string('channel', 30)->default('in_app');
            }
            if (! Schema::hasColumn('notifications', 'delivery_status')) {
                $table->string('delivery_status', 30)->default('sent');
            }
            if (! Schema::hasColumn('notifications', 'read_at')) {
                $table->timestamp('read_at')->nullable();
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('notifications', function (Blueprint $table) {
            foreach (['user_id', 'category', 'channel', 'delivery_status', 'read_at'] as $col) {
                if (Schema::hasColumn('notifications', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::dropIfExists('event_registrations');
        Schema::dropIfExists('parish_events');
        Schema::dropIfExists('appointments');
        Schema::dropIfExists('appointment_slots');
        Schema::dropIfExists('appointment_types');
        Schema::dropIfExists('announcement_reads');
        Schema::dropIfExists('announcements');
        Schema::dropIfExists('ministry_parishioner');
        Schema::dropIfExists('ministries');

        Schema::table('parishioners', function (Blueprint $table) {
            foreach (['date_of_birth', 'gender', 'address', 'barangay', 'civil_status', 'membership_status', 'household_id', 'household_role', 'privacy_consent_at'] as $col) {
                if (Schema::hasColumn('parishioners', $col)) {
                    $table->dropColumn($col);
                }
            }
        });

        Schema::dropIfExists('households');
    }
};
