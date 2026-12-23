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
#[Fillable(['name', 'email', 'email_verified_at', 'password', 'pin', 'role', 'status', 'parishioner_id', 'admin_id', 'is_parish_priest', 'can_handle_appointments'])]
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
            'is_parish_priest' => 'boolean',
            'can_handle_appointments' => 'boolean',
        ];
    }

    public function isParishPriest(): bool
    {
        return (bool) $this->is_parish_priest && $this->isSuperAdmin();
    }

    public function canBeAssignedAppointments(): bool
    {
        return (bool) $this->can_handle_appointments || $this->isParishPriest() || $this->role === 'staff' || $this->hasRole('Staff');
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
            || $this->hasRole('Super Admin');
    }

    public function isAdmin(): bool
    {
        return $this->isSuperAdmin();
    }

    public function isStaff(): bool
    {
        return $this->role === 'staff'
            || $this->hasRole('Staff')
            || $this->isSuperAdmin();
    }

    public function isServant(): bool
    {
        return ! $this->isStaff()
            && ($this->role === 'servant' || $this->hasRole('Servant'));
    }

    public function isParishioner(): bool
    {
        return ! $this->isStaff()
            && ! $this->isServant()
            && ($this->role === 'parishioner' || $this->hasRole('Parishioner'));
    }

    public function isMemberPortalUser(): bool
    {
        return $this->isServant() || $this->isParishioner();
    }

    public function displayRoleName(): string
    {
        if ($this->isSuperAdmin()) {
            return 'Super Admin';
        }
        if ($this->isStaff()) {
            return 'Staff';
        }
        if ($this->isServant()) {
            return 'Servant';
        }

        return 'Parishioner';
    }

    public function parishioner()
    {
        return $this->belongsTo(Parishioner::class, 'parishioner_id', 'id');
    }
}
