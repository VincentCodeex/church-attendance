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
        Schema::table('parishioners', function (Blueprint $table) {
            $table->timestamp('email_verified_at')->nullable()->after('email');
            $table->string('email_verification_status', 30)->default('pending')->after('email_verified_at'); // pending, verified, delivery_failed, expired
            $table->timestamp('email_verification_sent_at')->nullable()->after('email_verification_status');
            $table->timestamp('email_delivery_failed_at')->nullable()->after('email_verification_sent_at');
            $table->text('email_delivery_error')->nullable()->after('email_delivery_failed_at');
            $table->string('email_verified_address')->nullable()->after('email_delivery_error');
            $table->string('email_verification_token', 64)->nullable()->after('email_verified_address');

            $table->index(['email_verification_status', 'email']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('parishioners', function (Blueprint $table) {
            $table->dropIndex(['email_verification_status', 'email']);
            $table->dropColumn([
                'email_verified_at',
                'email_verification_status',
                'email_verification_sent_at',
                'email_delivery_failed_at',
                'email_delivery_error',
                'email_verified_address',
                'email_verification_token',
            ]);
        });
    }
};
