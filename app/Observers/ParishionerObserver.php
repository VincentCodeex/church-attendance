<?php

namespace App\Observers;

use App\Models\Ministry;
use App\Models\Parishioner;
use App\Services\RoleSynchronizationService;
use Illuminate\Support\Str;

class ParishionerObserver
{
    public function saved(Parishioner $parishioner): void
    {
        // Keep legacy ministry column and multi-ministry pivot table synchronized
        if ($parishioner->wasRecentlyCreated || $parishioner->wasChanged(['ministry', 'is_active', 'membership_status'])) {
            $ministryName = trim((string) ($parishioner->ministry ?? ''));

            if ($ministryName === '' || strtolower($ministryName) === 'none') {
                // If admin explicitly changed primary ministry to None from a ministry, detach if only 1 ministry existed
                if ($parishioner->wasChanged('ministry')) {
                    $oldMinistry = trim((string) $parishioner->getOriginal('ministry'));
                    if ($oldMinistry !== '' && strtolower($oldMinistry) !== 'none') {
                        $oldModel = Ministry::where('slug', Str::slug($oldMinistry))
                            ->orWhere('name', $oldMinistry)
                            ->first();
                        if ($oldModel) {
                            $parishioner->ministries()->detach($oldModel->id);
                        }
                    }
                }
            } else {
                $ministryModel = Ministry::firstOrCreate(
                    ['slug' => Str::slug($ministryName)],
                    [
                        'name' => $ministryName,
                        'description' => "Parish ministry: {$ministryName}",
                        'is_active' => true,
                    ]
                );

                $parishioner->ministries()->syncWithoutDetaching([
                    $ministryModel->id => [
                        'role_in_ministry' => 'Member',
                        'is_primary' => true,
                        'joined_at' => $parishioner->join_date ? $parishioner->join_date->format('Y-m-d') : now()->toDateString(),
                    ],
                ]);
            }

            app(RoleSynchronizationService::class)->syncForParishioner(
                $parishioner,
                $parishioner->wasRecentlyCreated ? 'parishioner_created' : 'parishioner_updated'
            );
        }
    }
}
