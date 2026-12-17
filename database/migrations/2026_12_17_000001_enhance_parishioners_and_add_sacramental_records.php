<?php

use App\Support\ParishionerNameFormatter;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Add structured parishioner profile, contact, address, and opaque QR token fields (all nullable/backward-compatible)
        Schema::table('parishioners', function (Blueprint $table) {
            if (! Schema::hasColumn('parishioners', 'first_name')) {
                $table->string('first_name', 120)->nullable()->after('name');
            }
            if (! Schema::hasColumn('parishioners', 'middle_name')) {
                $table->string('middle_name', 120)->nullable()->after('first_name');
            }
            if (! Schema::hasColumn('parishioners', 'last_name')) {
                $table->string('last_name', 120)->nullable()->after('middle_name');
            }
            if (! Schema::hasColumn('parishioners', 'name_extension')) {
                $table->string('name_extension', 40)->nullable()->after('last_name');
            }
            if (! Schema::hasColumn('parishioners', 'preferred_name')) {
                $table->string('preferred_name', 100)->nullable()->after('name_extension');
            }
            if (! Schema::hasColumn('parishioners', 'nationality')) {
                $table->string('nationality', 80)->nullable()->after('civil_status');
            }
            if (! Schema::hasColumn('parishioners', 'place_of_birth')) {
                $table->string('place_of_birth', 160)->nullable()->after('nationality');
            }
            if (! Schema::hasColumn('parishioners', 'occupation')) {
                $table->string('occupation', 120)->nullable()->after('place_of_birth');
            }
            if (! Schema::hasColumn('parishioners', 'previous_parish')) {
                $table->string('previous_parish', 180)->nullable()->after('occupation');
            }
            if (! Schema::hasColumn('parishioners', 'alternative_phone')) {
                $table->string('alternative_phone', 30)->nullable()->after('phone');
            }
            if (! Schema::hasColumn('parishioners', 'emergency_contact_name')) {
                $table->string('emergency_contact_name', 160)->nullable()->after('alternative_phone');
            }
            if (! Schema::hasColumn('parishioners', 'emergency_contact_phone')) {
                $table->string('emergency_contact_phone', 30)->nullable()->after('emergency_contact_name');
            }
            if (! Schema::hasColumn('parishioners', 'emergency_contact_relationship')) {
                $table->string('emergency_contact_relationship', 80)->nullable()->after('emergency_contact_phone');
            }
            if (! Schema::hasColumn('parishioners', 'house_number')) {
                $table->string('house_number', 80)->nullable()->after('address');
            }
            if (! Schema::hasColumn('parishioners', 'street')) {
                $table->string('street', 160)->nullable()->after('house_number');
            }
            if (! Schema::hasColumn('parishioners', 'purok_subdivision')) {
                $table->string('purok_subdivision', 160)->nullable()->after('street');
            }
            if (! Schema::hasColumn('parishioners', 'municipality_city')) {
                $table->string('municipality_city', 120)->nullable()->after('barangay');
            }
            if (! Schema::hasColumn('parishioners', 'province')) {
                $table->string('province', 120)->nullable()->after('municipality_city');
            }
            if (! Schema::hasColumn('parishioners', 'region')) {
                $table->string('region', 120)->nullable()->after('province');
            }
            if (! Schema::hasColumn('parishioners', 'zip_code')) {
                $table->string('zip_code', 10)->nullable()->after('region');
            }
            if (! Schema::hasColumn('parishioners', 'qr_token')) {
                $table->string('qr_token', 64)->nullable()->unique()->after('member_id');
            }
            if (! Schema::hasColumn('parishioners', 'merged_into_id')) {
                $table->string('merged_into_id')->nullable()->index()->after('is_active');
            }
        });

        // Safely backfill opaque QR tokens and reliably splittable legacy names without guessing
        $existing = DB::table('parishioners')->select('id', 'name', 'first_name', 'last_name', 'qr_token')->get();
        foreach ($existing as $row) {
            $updates = [];
            if (empty($row->qr_token)) {
                $token = ParishionerNameFormatter::generateQrToken();
                while (DB::table('parishioners')->where('qr_token', $token)->exists()) {
                    $token = ParishionerNameFormatter::generateQrToken();
                }
                $updates['qr_token'] = $token;
            }
            if (empty($row->first_name) && empty($row->last_name) && ! empty($row->name)) {
                $split = ParishionerNameFormatter::safeSplitLegacyName($row->name);
                if ($split['first_name'] !== null && $split['last_name'] !== null) {
                    $updates['first_name'] = $split['first_name'];
                    $updates['middle_name'] = $split['middle_name'];
                    $updates['last_name'] = $split['last_name'];
                    if ($split['name_extension'] !== null) {
                        $updates['name_extension'] = $split['name_extension'];
                    }
                }
            }
            if (! empty($updates)) {
                DB::table('parishioners')->where('id', $row->id)->update($updates);
            }
        }

        // 2. Sacramental Records table (Baptism, First Communion, Confirmation, Marriage)
        if (! Schema::hasTable('sacramental_records')) {
            Schema::create('sacramental_records', function (Blueprint $table) {
                $table->id();
                $table->string('parishioner_id')->index();
                $table->string('sacrament_type', 40)->index(); // Baptism, First Communion, Confirmation, Marriage
                $table->date('sacrament_date')->nullable();
                $table->string('church_parish', 180)->nullable();
                $table->string('certificate_number', 100)->nullable();
                $table->string('document_path')->nullable();
                $table->string('document_name')->nullable();
                $table->string('verification_status', 30)->default('pending')->index(); // pending, verified, rejected
                $table->unsignedBigInteger('verified_by')->nullable();
                $table->timestamp('verified_at')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->foreign('parishioner_id')->references('id')->on('parishioners')->cascadeOnDelete();
                $table->foreign('verified_by')->references('id')->on('users')->nullOnDelete();
                $table->foreign('created_by')->references('id')->on('users')->nullOnDelete();
            });
        }

        // 3. Appointment assigned_staff_id for processing accountability
        if (Schema::hasTable('appointments') && ! Schema::hasColumn('appointments', 'assigned_staff_id')) {
            Schema::table('appointments', function (Blueprint $table) {
                $table->unsignedBigInteger('assigned_staff_id')->nullable()->after('reviewed_by');
                $table->foreign('assigned_staff_id')->references('id')->on('users')->nullOnDelete();
            });
        }

        // 4. Notification dedupe_key to prevent duplicate notifications
        if (Schema::hasTable('notifications') && ! Schema::hasColumn('notifications', 'dedupe_key')) {
            Schema::table('notifications', function (Blueprint $table) {
                $table->string('dedupe_key', 120)->nullable()->index()->after('link');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('sacramental_records')) {
            Schema::dropIfExists('sacramental_records');
        }

        if (Schema::hasTable('appointments') && Schema::hasColumn('appointments', 'assigned_staff_id')) {
            Schema::table('appointments', function (Blueprint $table) {
                $table->dropForeign(['assigned_staff_id']);
                $table->dropColumn('assigned_staff_id');
            });
        }

        if (Schema::hasTable('notifications') && Schema::hasColumn('notifications', 'dedupe_key')) {
            Schema::table('notifications', function (Blueprint $table) {
                $table->dropColumn('dedupe_key');
            });
        }
    }
};
