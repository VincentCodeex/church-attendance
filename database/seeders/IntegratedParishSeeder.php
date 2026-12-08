<?php

namespace Database\Seeders;

use App\Models\AppointmentType;
use App\Models\Ministry;
use App\Models\Parishioner;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class IntegratedParishSeeder extends Seeder
{
    /**
     * Safe, 100% idempotent seeder for the Integrated Parish Management System.
     * Never deletes existing users, parishioners, masses, or attendance records.
     */
    public function run(): void
    {
        app()[PermissionRegistrar::class]->forgetCachedPermissions();

        // 1. Seed New Integrated Parish Management Permissions
        $newPermissions = [
            ['name' => 'view-households', 'category' => 'Households', 'module' => 'Household Management'],
            ['name' => 'manage-households', 'category' => 'Households', 'module' => 'Household Management'],
            ['name' => 'view-announcements', 'category' => 'Announcements', 'module' => 'Announcement Center'],
            ['name' => 'manage-announcements', 'category' => 'Announcements', 'module' => 'Announcement Center'],
            ['name' => 'view-appointments', 'category' => 'Appointments', 'module' => 'Parish Appointments'],
            ['name' => 'request-appointments', 'category' => 'Appointments', 'module' => 'Parish Appointments'],
            ['name' => 'manage-appointments', 'category' => 'Appointments', 'module' => 'Parish Appointments'],
            ['name' => 'view-events', 'category' => 'Events', 'module' => 'Parish Events & Calendar'],
            ['name' => 'manage-events', 'category' => 'Events', 'module' => 'Parish Events & Calendar'],
            ['name' => 'view-ministries', 'category' => 'Ministries', 'module' => 'Ministry Management'],
            ['name' => 'manage-ministries', 'category' => 'Ministries', 'module' => 'Ministry Management'],
            ['name' => 'view-analytics', 'category' => 'Analytics', 'module' => 'Parish Reports & Analytics'],
        ];

        $createdPermNames = [];
        foreach ($newPermissions as $item) {
            Permission::updateOrCreate(
                ['name' => $item['name'], 'guard_name' => 'web'],
                ['category' => $item['category'], 'module' => $item['module']]
            );
            $createdPermNames[] = $item['name'];
        }

        // Ensure proposed roles exist cleanly alongside existing roles
        $parishPriestRole = Role::firstOrCreate(['name' => 'parish_priest', 'guard_name' => 'web']);
        $parishPriestTitle = Role::firstOrCreate(['name' => 'Parish Priest', 'guard_name' => 'web']);
        $ministryMemberRole = Role::firstOrCreate(['name' => 'ministry_member', 'guard_name' => 'web']);
        $ministryMemberTitle = Role::firstOrCreate(['name' => 'Ministry Member', 'guard_name' => 'web']);

        // Grant all new permissions to super_admin, admin, and parish_priest
        foreach (['super_admin', 'Super Admin', 'admin', 'Admin', 'parish_priest', 'Parish Priest'] as $rName) {
            if ($role = Role::where('name', $rName)->where('guard_name', 'web')->first()) {
                $role->givePermissionTo($createdPermNames);
            }
        }

        // Ensure parish_priest also gets core dashboard & view permissions
        foreach ([$parishPriestRole, $parishPriestTitle] as $role) {
            foreach (['view-dashboard', 'view admin dashboard', 'view-parishioners-database', 'view-mass-schedules', 'view-pastoral-reports', 'export-reports', 'view notifications'] as $pName) {
                if (Permission::where('name', $pName)->where('guard_name', 'web')->exists()) {
                    $role->givePermissionTo($pName);
                }
            }
        }

        // Staff permissions
        foreach (['staff', 'Staff'] as $rName) {
            if ($role = Role::where('name', $rName)->where('guard_name', 'web')->first()) {
                $role->givePermissionTo([
                    'view-households', 'manage-households',
                    'view-announcements', 'manage-announcements',
                    'view-appointments', 'manage-appointments',
                    'view-events', 'manage-events',
                    'view-ministries', 'view-analytics',
                ]);
            }
        }

        // Coordinator permissions
        foreach (['coordinator', 'Coordinator'] as $rName) {
            if ($role = Role::where('name', $rName)->where('guard_name', 'web')->first()) {
                $role->givePermissionTo([
                    'view-households',
                    'view-announcements',
                    'view-appointments',
                    'view-events',
                    'view-ministries', 'manage-ministries',
                    'view-analytics',
                ]);
            }
        }

        // Parishioner & Ministry Member self-service permissions
        foreach (['parishioner', 'User', 'ministry_member', 'Ministry Member'] as $rName) {
            if ($role = Role::where('name', $rName)->where('guard_name', 'web')->first()) {
                $role->givePermissionTo([
                    'view-announcements',
                    'view-appointments',
                    'request-appointments',
                    'view-events',
                ]);
                if (in_array($rName, ['ministry_member', 'Ministry Member'], true)) {
                    foreach (['view-dashboard', 'view user dashboard', 'view-mass-schedules', 'view-ministries'] as $pName) {
                        if (Permission::where('name', $pName)->where('guard_name', 'web')->exists()) {
                            $role->givePermissionTo($pName);
                        }
                    }
                }
            }
        }

        // 2. Seed Core Parish Ministries (preserving existing 5 core + liturgical ministries)
        $ministries = [
            ['name' => 'Altar Server', 'description' => 'Ministry of Altar Servers assisting priests during Eucharistic celebrations and liturgical rites.', 'meeting_schedule' => 'Every Saturday, 3:00 PM'],
            ['name' => 'Lourdes', 'description' => 'Lourdes Ministry providing dedicated sanctuary support and Marian liturgical service.', 'meeting_schedule' => 'First Saturday of the Month, 9:00 AM'],
            ['name' => 'Choir', 'description' => 'Parish Liturgical Choir leading sacred hymns, psalms, and Mass responses.', 'meeting_schedule' => 'Every Friday, 6:00 PM'],
            ['name' => 'Lector & Commentator', 'description' => 'Readers / Lectors & Commentators proclaiming the Sacred Scriptures and guiding assembly prayers.', 'meeting_schedule' => 'Every Saturday, 4:00 PM'],
            ['name' => 'SocCom', 'description' => 'Social Communications (SOCOM) managing parish livestreaming, photography, and digital announcements.', 'meeting_schedule' => 'Every Sunday, 2:00 PM'],
            ['name' => 'LML', 'description' => 'Lay Ministers of the Liturgy assisting in Holy Communion distribution and pastoral visits.', 'meeting_schedule' => 'Second Saturday of the Month, 8:00 AM'],
            ['name' => 'Usher', 'description' => 'Hospitality Ushers welcoming parishioners, managing seating, and assisting entrance check-in.', 'meeting_schedule' => 'Every Sunday, 7:00 AM'],
            ['name' => 'Pianist & Organist', 'description' => 'Sacred Music Instrumentalists accompanying parish choirs during Mass celebrations.', 'meeting_schedule' => 'Every Friday, 6:00 PM'],
            ['name' => 'Sound & Media AV', 'description' => 'Technical Audio-Visual Ministry handling sanctuary microphones, mixers, and projection.', 'meeting_schedule' => 'Every Saturday, 5:00 PM'],
        ];

        $ministryMap = [];
        foreach ($ministries as $m) {
            $record = Ministry::firstOrCreate(
                ['slug' => Str::slug($m['name'])],
                [
                    'name' => $m['name'],
                    'description' => $m['description'],
                    'meeting_schedule' => $m['meeting_schedule'],
                    'is_active' => true,
                ]
            );
            $ministryMap[strtolower($record->name)] = $record;
        }

        // Sync existing parishioners' primary ministry into the multi-ministry pivot without duplication
        foreach (Parishioner::all() as $p) {
            $mName = trim((string) ($p->ministry ?? ''));
            if ($mName === '' || strtolower($mName) === 'none') {
                continue;
            }
            $lookup = strtolower($mName);
            $ministry = $ministryMap[$lookup] ?? Ministry::firstOrCreate(
                ['slug' => Str::slug($mName)],
                ['name' => $mName, 'description' => "Parish ministry: {$mName}", 'is_active' => true]
            );
            $ministryMap[$lookup] = $ministry;

            $p->ministries()->syncWithoutDetaching([
                $ministry->id => [
                    'role_in_ministry' => 'Member',
                    'is_primary' => true,
                    'joined_at' => $p->join_date ?? now()->toDateString(),
                ],
            ]);
        }

        // 3. Seed All 9 Official Parish Appointment Categories
        $appointmentTypes = [
            [
                'name' => 'Baptism Appointment',
                'description' => 'Schedule infant or adult Sacrament of Baptism and pre-Jordan seminar.',
                'duration_minutes' => 45,
                'daily_limit' => 6,
                'requires_document' => true,
                'required_documents_note' => 'PSA Birth Certificate of child and Marriage Certificate of parents (if married).',
            ],
            [
                'name' => 'Wedding Appointment',
                'description' => 'Book canonical interview, Pre-Cana seminar, and Church Wedding date.',
                'duration_minutes' => 60,
                'daily_limit' => 3,
                'requires_document' => true,
                'required_documents_note' => 'Baptismal & Confirmation Certificates (for marriage purposes), CENOMAR, and Marriage License.',
            ],
            [
                'name' => 'Funeral Service Arrangements',
                'description' => 'Coordinate Requiem Mass, funeral blessing, and burial rites.',
                'duration_minutes' => 45,
                'daily_limit' => 4,
                'requires_document' => true,
                'required_documents_note' => 'Death Certificate or hospital clearance document.',
            ],
            [
                'name' => 'House Blessing',
                'description' => 'Request a priest to bless a new or renovated family home.',
                'duration_minutes' => 45,
                'daily_limit' => 4,
                'requires_document' => false,
                'required_documents_note' => 'Please include exact address, barangay, and nearby landmarks in the details.',
            ],
            [
                'name' => 'Vehicle Blessing',
                'description' => 'Request a blessing for a newly acquired vehicle at the parish grounds.',
                'duration_minutes' => 20,
                'daily_limit' => 8,
                'requires_document' => false,
                'required_documents_note' => 'Include vehicle type and plate/conduction number.',
            ],
            [
                'name' => 'Priest Consultation',
                'description' => 'Pastoral counseling, spiritual direction, or personal consultation with the Parish Priest.',
                'duration_minutes' => 30,
                'daily_limit' => 5,
                'requires_document' => false,
                'required_documents_note' => null,
            ],
            [
                'name' => 'Parish Office Consultation',
                'description' => 'General parish office inquiries, GKK coordination, or ministry concerns.',
                'duration_minutes' => 30,
                'daily_limit' => 8,
                'requires_document' => false,
                'required_documents_note' => null,
            ],
            [
                'name' => 'Document Requests',
                'description' => 'Request Baptismal, Confirmation, Marriage Certificates, or Parish Clearance.',
                'duration_minutes' => 20,
                'daily_limit' => 12,
                'requires_document' => true,
                'required_documents_note' => 'Valid government ID or authorization letter if requesting on behalf of a family member.',
            ],
            [
                'name' => 'Other Parish Services',
                'description' => 'Anointing of the Sick, Mass intentions, or other pastoral requests.',
                'duration_minutes' => 30,
                'daily_limit' => 6,
                'requires_document' => false,
                'required_documents_note' => null,
            ],
        ];

        foreach ($appointmentTypes as $type) {
            AppointmentType::firstOrCreate(
                ['slug' => Str::slug($type['name'])],
                array_merge($type, ['is_active' => true])
            );
        }

        app()[PermissionRegistrar::class]->forgetCachedPermissions();
    }
}
