<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ActivityLog extends Model
{
    protected $fillable = [
        'user_id',
        'user_name',
        'action',
        'module',
        'description',
        'ip_address',
    ];

    public static function record(string $action, string $module, string $description, $user = null): self
    {
        $u = $user ?? auth()->user();

        return self::create([
            'user_id' => $u ? $u->id : null,
            'user_name' => $u ? $u->name : 'System / Sanctuary Kiosk',
            'action' => $action,
            'module' => $module,
            'description' => $description,
            'ip_address' => request()->ip() ?? '127.0.0.1',
        ]);
    }
}
