<?php

namespace Database\Seeders;

use App\Models\Admin;
use App\Models\AttendanceRecord;
use App\Models\Gkk;
use App\Models\MassCelebration;
use App\Models\MassMinistrySlot;
use App\Models\MassSlotAssignment;
use App\Models\Parishioner;
use App\Models\ParishSetting;
use Illuminate\Database\Seeder;

class ParishDatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Single Admin Only
        Admin::query()->delete();
        $admin = [
            'id' => 'admin-1',
            'name' => "Fr. Hermes 'Larry' Sabud, SM",
            'title' => 'Parish Priest & Administrator',
            'username' => '@fr.larry',
            'email' => 'fr.larry@fatimaparish.ph',
            'pin' => '1917',
            'initials' => 'FH',
            'role' => 'Parish Priest',
            'avatar_color' => 'bg-amber-600',
        ];
        Admin::create($admin);

        // 2. 24 GKKs Across Zones 1 to 5 (Exclusively)
        Gkk::query()->delete();
        $gkks = [
            // ZONE 1 (4 GKKs)
            ['zone' => 'Zone 1', 'name' => 'Sto. Rosario, Bandera'],
            ['zone' => 'Zone 1', 'name' => 'Sto. Tomas, Balabag'],
            ['zone' => 'Zone 1', 'name' => 'Sto. Niño, Bandera'],
            ['zone' => 'Zone 1', 'name' => 'Sto. Niño, Mahayahay'],

            // ZONE 2 (4 GKKs)
            ['zone' => 'Zone 2', 'name' => 'Sta. Catalina, Lungag'],
            ['zone' => 'Zone 2', 'name' => 'San Miguel, Lungag'],
            ['zone' => 'Zone 2', 'name' => 'San Roque, San Roque'],
            ['zone' => 'Zone 2', 'name' => 'San Agustin, Upper Matti'],

            // ZONE 3 (5 GKKs)
            ['zone' => 'Zone 3', 'name' => 'Sto. Niño, Colorado'],
            ['zone' => 'Zone 3', 'name' => 'San Miguel, Colorado'],
            ['zone' => 'Zone 3', 'name' => 'San Vicente Ferrer, Colorado'],
            ['zone' => 'Zone 3', 'name' => 'San Isidro Labrador, Bagsak'],
            ['zone' => 'Zone 3', 'name' => 'San Francisco, Colorado'],

            // ZONE 4 (6 GKKs)
            ['zone' => 'Zone 4', 'name' => 'Birhen sa Guadalupe, Matti'],
            ['zone' => 'Zone 4', 'name' => 'Mother of Perpetual Help, Matti'],
            ['zone' => 'Zone 4', 'name' => 'Birhen sa Fatima, Matti'],
            ['zone' => 'Zone 4', 'name' => 'Sto. Niño, Bliss-Matti'],
            ['zone' => 'Zone 4', 'name' => 'San Vicente Ferrer, Upper Matti'],
            ['zone' => 'Zone 4', 'name' => 'San Isidro, Albaracin'],

            // ZONE 5 (5 GKKs)
            ['zone' => 'Zone 5', 'name' => 'San Vicente Ferrer, USA'],
            ['zone' => 'Zone 5', 'name' => 'San Agustin, San Agustin'],
            ['zone' => 'Zone 5', 'name' => 'Sta. Catalina, LSA'],
            ['zone' => 'Zone 5', 'name' => 'Sto. Niño, Colonan-Matti'],
            ['zone' => 'Zone 5', 'name' => 'San Isidro Labrador, Riverside'],
        ];

        foreach ($gkks as $g) {
            Gkk::create($g);
        }

        // 3. Authentic Parishioners traced from historical data
        AttendanceRecord::query()->delete();
        MassSlotAssignment::query()->delete();
        Parishioner::query()->delete();

        $pVincent = Parishioner::create([
            'id' => 'par-1789392998-349',
            'member_id' => 'FAT-2026-001',
            'name' => 'Vincent Anthony P. Dela Cruz',
            'pin' => '1119',
            'zone' => 'Zone 5',
            'gkk' => 'San Vicente Ferrer, USA',
            'ministry' => 'Altar Server',
            'email' => 'vincentanthony.delacruz8@gmail.com',
            'phone' => '09381540774',
            'avatar_url' => null,
            'is_active' => true,
            'join_date' => '2026-09-14',
        ]);

        $pJayson = Parishioner::create([
            'id' => 'par-1789478531-104',
            'member_id' => 'FAT-2026-002',
            'name' => 'Jayson Lozada',
            'pin' => '1002',
            'zone' => 'Zone 1',
            'gkk' => 'Sto. Rosario, Bandera',
            'ministry' => 'Altar Server',
            'email' => 'jaysonlozada@gmail.com',
            'phone' => '09175551234',
            'avatar_url' => null,
            'is_active' => true,
            'join_date' => '2026-09-15',
        ]);

        $pRowella = Parishioner::create([
            'id' => 'par-1789920685-733',
            'member_id' => 'FAT-2026-003',
            'name' => 'Rowella Jane V. Fernando',
            'pin' => '1022',
            'zone' => 'Zone 4',
            'gkk' => 'Sto. Niño, Bliss-Matti',
            'ministry' => 'SocCom',
            'email' => 'fernandorowellajane@gmail.com',
            'phone' => '09911386469',
            'avatar_url' => null,
            'is_active' => true,
            'join_date' => '2026-09-21',
        ]);

        // 4. Single Mass Celebration traced from historical data
        MassCelebration::query()->delete();
        $celebration = MassCelebration::create([
            'id' => 'mass-1789920983',
            'name' => 'Sunday Mass',
            'season' => '24th Sunday in Ordinary Time (Year B)',
            'date' => '2026-10-22',
            'time' => '4:30 PM',
            'presider' => 'Fr. John Guo, SM',
            'language' => 'Cebuano',
            'type_badge' => 'YOUTH MASS',
            'is_active' => true,
            'is_completed' => false,
            'completed_at' => null,
        ]);

        $slotsData = [
            ['ministry' => 'Altar Server', 'required_count' => 11],
            ['ministry' => 'Choir', 'required_count' => 8],
            ['ministry' => 'Lector & Commentator', 'required_count' => 5],
            ['ministry' => 'LML', 'required_count' => 6],
            ['ministry' => 'Lourdes', 'required_count' => 6],
            ['ministry' => 'Usher', 'required_count' => 3],
            ['ministry' => 'Sound & Media AV', 'required_count' => 3],
            ['ministry' => 'SocCom', 'required_count' => 2],
            ['ministry' => 'Pianist & Organist', 'required_count' => 2],
        ];

        $createdSlots = [];
        foreach ($slotsData as $sData) {
            $createdSlots[$sData['ministry']] = MassMinistrySlot::create([
                'mass_id' => $celebration->id,
                'ministry' => $sData['ministry'],
                'required_count' => $sData['required_count'],
            ]);
        }

        // Slot assignments
        if (isset($createdSlots['Altar Server'])) {
            MassSlotAssignment::create([
                'mass_ministry_slot_id' => $createdSlots['Altar Server']->id,
                'parishioner_id' => $pVincent->id,
            ]);
            MassSlotAssignment::create([
                'mass_ministry_slot_id' => $createdSlots['Altar Server']->id,
                'parishioner_id' => $pJayson->id,
            ]);
        }
        if (isset($createdSlots['SocCom'])) {
            MassSlotAssignment::create([
                'mass_ministry_slot_id' => $createdSlots['SocCom']->id,
                'parishioner_id' => $pRowella->id,
            ]);
        }

        // 5. Attendance records: Leave completely clean / un-checked since Mass is scheduled for Oct 22
        AttendanceRecord::query()->delete();

        // 5. Settings
        ParishSetting::set('active_mass_id', 'mass-1789920983');
        ParishSetting::set('current_admin_id', 'admin-1');
        ParishSetting::set('parish_name', 'Our Lady of Fatima Parish');
        ParishSetting::set('diocese', 'Diocese of Digos');
        ParishSetting::set('liturgical_season', 'Ordinary Time');

        // 6. Run RBAC Roles and Permissions Seeder
        $this->call(RbacPermissionSeeder::class);
    }
}
