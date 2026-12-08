<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Fortify\Contracts\PasskeyUser;
use Laravel\Fortify\PasskeyAuthenticatable;
use Laravel\Fortify\TwoFactorAuthenticatable;
use Spatie\Permission\Traits\HasRoles;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property string|null $pin
 * @property string $role
 * @property string|null $parishioner_id
 * @property string|null $admin_id
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'email', 'email_verified_at', 'password', 'pin', 'role', 'status', 'parishioner_id', 'admin_id'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token'])]
class User extends Authenticatable implements PasskeyUser
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasRoles, Notifiable, PasskeyAuthenticatable, TwoFactorAuthenticatable;

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
        ];
    }

    public function isActive(): bool
    {
        $status = strtolower((string) ($this->status ?? 'active'));

        return ! in_array($status, ['inactive', 'suspended', 'banned', 'deactivated'], true);
    }

    public function isSuspended(): bool
    {
        return strtolower((string) $this->status) === 'suspended';
    }

    public function isBanned(): bool
    {
        return strtolower((string) $this->status) === 'banned';
    }

    public function isInactive(): bool
    {
        return strtolower((string) $this->status) === 'inactive';
    }

    public function isDeactivated(): bool
    {
        return strtolower((string) $this->status) === 'deactivated';
    }

    public function isSuperAdmin(): bool
    {
        return $this->role === 'super_admin'
            || $this->hasRole(['super_admin', 'Super Admin']);
    }

    public function isAdmin(): bool
    {
        return $this->role === 'admin'
            || $this->role === 'parish_priest'
            || $this->hasRole(['admin', 'Admin', 'parish_priest', 'Parish Priest'])
            || $this->isSuperAdmin();
    }

    public function isStaff(): bool
    {
        return $this->role === 'staff'
            || $this->role === 'coordinator'
            || $this->hasRole(['staff', 'Staff', 'coordinator', 'Coordinator'])
            || $this->isAdmin();
    }

    public function isParishioner(): bool
    {
        return $this->role === 'parishioner'
            || $this->role === 'ministry_member'
            || $this->hasRole(['parishioner', 'User', 'ministry_member', 'Ministry Member']);
    }

    public function parishioner()
    {
        return $this->belongsTo(Parishioner::class, 'parishioner_id', 'id');
    }
}
