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
        $tableNames = config('permission.table_names');

        if (! empty($tableNames['permissions'])) {
            Schema::table($tableNames['permissions'], function (Blueprint $table) {
                if (! Schema::hasColumn($table->getTable(), 'category')) {
                    $table->string('category')->nullable()->after('guard_name');
                }
                if (! Schema::hasColumn($table->getTable(), 'module')) {
                    $table->string('module')->nullable()->after('category');
                }
            });
        }

        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'pin')) {
                $table->string('pin')->nullable()->after('password');
            }
            if (! Schema::hasColumn('users', 'role')) {
                $table->string('role')->default('parishioner')->after('pin');
            }
            if (! Schema::hasColumn('users', 'parishioner_id')) {
                $table->string('parishioner_id')->nullable()->after('role');
            }
            if (! Schema::hasColumn('users', 'admin_id')) {
                $table->string('admin_id')->nullable()->after('parishioner_id');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        $tableNames = config('permission.table_names');

        if (! empty($tableNames['permissions'])) {
            Schema::table($tableNames['permissions'], function (Blueprint $table) {
                if (Schema::hasColumn($table->getTable(), 'module')) {
                    $table->dropColumn('module');
                }
                if (Schema::hasColumn($table->getTable(), 'category')) {
                    $table->dropColumn('category');
                }
            });
        }

        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'admin_id')) {
                $table->dropColumn('admin_id');
            }
            if (Schema::hasColumn('users', 'parishioner_id')) {
                $table->dropColumn('parishioner_id');
            }
            if (Schema::hasColumn('users', 'role')) {
                $table->dropColumn('role');
            }
            if (Schema::hasColumn('users', 'pin')) {
                $table->dropColumn('pin');
            }
        });
    }
};
