<?php

namespace Tests\Feature;

use App\Mail\ParishionerEmailVerificationMail;
use App\Models\Parishioner;
use App\Models\User;
use App\Services\EmailDeliverabilityService;
use App\Services\ParishionerVerificationService;
use Database\Seeders\RbacPermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class ParishionerEmailVerificationTest extends TestCase
{
    use RefreshDatabase;

    protected User $superAdmin;

    protected User $regularUser;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RbacPermissionSeeder::class);

        $this->superAdmin = User::where('email', 'fr.larry@fatimaparish.ph')->first()
            ?: User::factory()->create([
                'name' => "Fr. Hermes 'Larry' Sabud, SM",
                'email' => 'fr.larry@fatimaparish.ph',
                'role' => 'super_admin',
                'status' => 'active',
            ]);
        $this->superAdmin->syncRoles(['Super Admin']);

        $this->regularUser = User::factory()->create([
            'name' => 'Ordinary Parish Member',
            'email' => 'ordinary.parishioner@example.com',
            'role' => 'parishioner',
            'status' => 'active',
        ]);
        $this->regularUser->syncRoles(['Parishioner']);
    }

    protected function createParishioner(array $attributes = []): Parishioner
    {
        static $counter = 100;
        $counter++;

        return Parishioner::create(array_merge([
            'id' => "par-test-{$counter}-".uniqid(),
            'member_id' => 'FAT-2026-'.str_pad((string) $counter, 3, '0', STR_PAD_LEFT),
            'name' => "Parishioner {$counter}",
            'zone' => 'Zone 1',
            'gkk' => 'San Jose Chapel',
            'ministry' => 'Altar Server',
            'pin' => '1234',
            'email' => "member{$counter}@gmail.com",
            'phone' => '09171234567',
            'is_active' => true,
            'join_date' => now()->toDateString(),
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => now(),
        ], $attributes));
    }

    public function test_super_admin_registers_parishioner_with_valid_email_delivers_verification_mail_and_sets_pending()
    {
        Mail::fake();

        $payload = [
            'name' => 'Maria Consolacion Santos',
            'zone' => 'Zone 1',
            'gkk' => 'San Jose Chapel',
            'ministry' => 'Choir',
            'pin' => '1234',
            'email' => 'maria.santos@gmail.com',
            'phone' => '09171234567',
        ];

        $response = $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/parishioners', $payload);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'verification_status' => 'pending',
            ]);

        $this->assertDatabaseHas('parishioners', [
            'email' => 'maria.santos@gmail.com',
            'email_verification_status' => 'pending',
            'email_verified_at' => null,
        ]);

        Mail::assertSent(ParishionerEmailVerificationMail::class, function ($mail) {
            return $mail->hasTo('maria.santos@gmail.com')
                && str_contains($mail->verificationUrl, '/parish/verify-email/');
        });
    }

    public function test_registration_rejects_invalid_email_format()
    {
        Mail::fake();

        $payload = [
            'name' => 'Invalid Email Member',
            'zone' => 'Zone 1',
            'gkk' => 'San Jose Chapel',
            'ministry' => 'Altar Server',
            'pin' => '4321',
            'email' => 'invalid-not-an-email',
            'phone' => '09171234567',
        ];

        $response = $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/parishioners', $payload);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['email']);

        Mail::assertNothingSent();
    }

    public function test_registration_rejects_disposable_email_address()
    {
        Mail::fake();

        $payload = [
            'name' => 'Disposable Mail User',
            'zone' => 'Zone 2',
            'gkk' => 'San Isidro Chapel',
            'ministry' => 'Altar Server',
            'pin' => '9999',
            'email' => 'fakeuser@mailinator.com',
            'phone' => '09171234567',
        ];

        $response = $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/parishioners', $payload);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['email']);

        Mail::assertNothingSent();
    }

    public function test_registration_rejects_duplicate_parishioner_email()
    {
        Mail::fake();

        $this->createParishioner([
            'email' => 'existing.member@gmail.com',
        ]);

        $payload = [
            'name' => 'Duplicate Email Attempt',
            'zone' => 'Zone 1',
            'gkk' => 'San Jose Chapel',
            'ministry' => 'Choir',
            'pin' => '5678',
            'email' => 'existing.member@gmail.com',
            'phone' => '09171234567',
        ];

        $response = $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/parishioners', $payload);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['email']);

        Mail::assertNothingSent();
    }

    public function test_registration_rejects_nonexistent_email_domain()
    {
        Mail::fake();

        $payload = [
            'name' => 'Nonexistent Domain User',
            'zone' => 'Zone 3',
            'gkk' => 'San Vicente Chapel',
            'ministry' => 'Choir',
            'pin' => '7777',
            'email' => 'testuser@nonexistent-domain-church-xyz-987654.com',
            'phone' => '09171234567',
        ];

        $response = $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/parishioners', $payload);

        $response->assertStatus(422)
            ->assertJsonValidationErrors(['email']);

        Mail::assertNothingSent();
    }

    public function test_failed_smtp_delivery_records_delivery_failed_status()
    {
        // Mock VerificationService to simulate an SMTP exception during registration
        $deliverability = app(EmailDeliverabilityService::class);
        $mockVerificationService = new class($deliverability) extends ParishionerVerificationService
        {
            public function sendVerificationEmail(Parishioner $parishioner): array
            {
                $parishioner->update([
                    'email_verification_status' => 'delivery_failed',
                    'email_delivery_failed_at' => now(),
                    'email_delivery_error' => 'Connection to smtp.gmail.com:587 timed out.',
                ]);

                return [
                    'status' => 'delivery_failed',
                    'message' => 'Connection to smtp.gmail.com:587 timed out.',
                    'error' => 'Connection to smtp.gmail.com:587 timed out.',
                ];
            }
        };

        $this->app->instance(ParishionerVerificationService::class, $mockVerificationService);

        $payload = [
            'name' => 'Failed Delivery User',
            'zone' => 'Zone 1',
            'gkk' => 'San Jose Chapel',
            'ministry' => 'Choir',
            'pin' => '3333',
            'email' => 'delivery.failure@gmail.com',
            'phone' => '09171234567',
        ];

        $response = $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/parishioners', $payload);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'verification_status' => 'delivery_failed',
            ]);

        $this->assertDatabaseHas('parishioners', [
            'email' => 'delivery.failure@gmail.com',
            'email_verification_status' => 'delivery_failed',
            'email_verified_at' => null,
        ]);

        $parishioner = Parishioner::where('email', 'delivery.failure@gmail.com')->first();
        $this->assertNotNull($parishioner->email_delivery_failed_at);
        $this->assertStringContainsString('Connection to smtp.gmail.com', $parishioner->email_delivery_error);
    }

    public function test_clicking_valid_signed_verification_link_marks_email_verified()
    {
        $parishioner = $this->createParishioner([
            'name' => 'Juan Dela Cruz',
            'email' => 'juan.delacruz@gmail.com',
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => now()->subMinutes(10),
            'email_verified_at' => null,
        ]);

        // Link with user account
        $linkedUser = User::factory()->create([
            'email' => 'juan.delacruz@gmail.com',
            'email_verified_at' => null,
        ]);

        $signedUrl = URL::temporarySignedRoute(
            'parish.verification.verify',
            now()->addHours(48),
            [
                'id' => $parishioner->id,
                'hash' => sha1('juan.delacruz@gmail.com'),
            ]
        );

        $response = $this->get($signedUrl);

        $response->assertStatus(200)
            ->assertViewIs('emails.verification-result')
            ->assertViewHas('result', 'verified');

        $parishioner->refresh();
        $this->assertEquals('verified', $parishioner->email_verification_status);
        $this->assertNotNull($parishioner->email_verified_at);
        $this->assertEquals('juan.delacruz@gmail.com', $parishioner->email_verified_address);

        // Linked user email_verified_at must be synchronized
        $linkedUser->refresh();
        $this->assertNotNull($linkedUser->email_verified_at);
    }

    public function test_clicking_expired_verification_link_does_not_verify_email()
    {
        $parishioner = $this->createParishioner([
            'name' => 'Pedro Penduko',
            'email' => 'pedro.penduko@gmail.com',
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => now()->subDays(3),
            'email_verified_at' => null,
        ]);

        // Generate URL expired 1 hour ago
        $expiredUrl = URL::temporarySignedRoute(
            'parish.verification.verify',
            now()->subHour(),
            [
                'id' => $parishioner->id,
                'hash' => sha1('pedro.penduko@gmail.com'),
            ]
        );

        $response = $this->get($expiredUrl);

        $response->assertStatus(200)
            ->assertViewIs('emails.verification-result')
            ->assertViewHas('result', 'expired');

        $parishioner->refresh();
        $this->assertNull($parishioner->email_verified_at);
        $this->assertEquals('expired', $parishioner->email_verification_status);
    }

    public function test_tampered_or_invalid_signature_does_not_verify_email()
    {
        $parishioner = $this->createParishioner([
            'name' => 'Tampered Link User',
            'email' => 'tampered.user@gmail.com',
            'email_verification_status' => 'pending',
            'email_verified_at' => null,
        ]);

        // URL with wrong hash and invalid signature
        $tamperedUrl = route('parish.verification.verify', [
            'id' => $parishioner->id,
            'hash' => 'invalid-hash-value',
            'signature' => 'forged-signature',
        ]);

        $response = $this->get($tamperedUrl);

        $response->assertStatus(200)
            ->assertViewIs('emails.verification-result')
            ->assertViewHas('result', 'invalid');

        $parishioner->refresh();
        $this->assertNull($parishioner->email_verified_at);
    }

    public function test_correcting_email_address_resets_verification_status_and_dispatches_new_link()
    {
        Mail::fake();

        $parishioner = $this->createParishioner([
            'name' => 'Typo Member',
            'email' => 'typo.member@gmail.com',
            'email_verification_status' => 'delivery_failed',
            'email_verified_at' => null,
        ]);

        $response = $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/parishioners/{$parishioner->id}/correct-email", [
                'email' => 'corrected.member@gmail.com',
            ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'status' => 'pending',
            ]);

        $parishioner->refresh();
        $this->assertEquals('corrected.member@gmail.com', $parishioner->email);
        $this->assertEquals('pending', $parishioner->email_verification_status);
        $this->assertNull($parishioner->email_verified_at);
        $this->assertNull($parishioner->email_delivery_failed_at);

        Mail::assertSent(ParishionerEmailVerificationMail::class, function ($mail) {
            return $mail->hasTo('corrected.member@gmail.com');
        });
    }

    public function test_resend_verification_email_is_rate_limited_to_60_seconds()
    {
        Mail::fake();

        $parishioner = $this->createParishioner([
            'email' => 'ratelimit.test@gmail.com',
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => now(), // Sent right now
        ]);

        // Attempting to resend within 60 seconds should return 429
        $response = $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/parishioners/{$parishioner->id}/resend-verification");

        $response->assertStatus(429)
            ->assertJson([
                'success' => false,
            ]);

        Mail::assertNothingSent();

        // Fast-forward sent_at to 2 minutes ago
        $parishioner->update(['email_verification_sent_at' => now()->subMinutes(2)]);

        $responseAfterCooldown = $this->actingAs($this->superAdmin)
            ->postJson("/api/parish/parishioners/{$parishioner->id}/resend-verification");

        $responseAfterCooldown->assertStatus(200)
            ->assertJson([
                'success' => true,
            ]);

        Mail::assertSent(ParishionerEmailVerificationMail::class, function ($mail) {
            return $mail->hasTo('ratelimit.test@gmail.com');
        });
    }

    public function test_updating_parishioner_email_resets_verification_status()
    {
        Mail::fake();

        $parishioner = $this->createParishioner([
            'name' => 'Antonio Luna',
            'email' => 'antonio.luna@gmail.com',
            'email_verification_status' => 'verified',
            'email_verified_at' => now()->subDays(5),
            'email_verified_address' => 'antonio.luna@gmail.com',
        ]);

        $response = $this->actingAs($this->superAdmin)
            ->putJson("/api/parish/parishioners/{$parishioner->id}", [
                'name' => 'Antonio Luna',
                'zone' => $parishioner->zone,
                'gkk' => $parishioner->gkk,
                'ministry' => $parishioner->ministry,
                'pin' => $parishioner->pin,
                'email' => 'general.luna@gmail.com',
                'phone' => $parishioner->phone,
            ]);

        $response->assertStatus(200);

        $parishioner->refresh();
        $this->assertEquals('general.luna@gmail.com', $parishioner->email);
        $this->assertEquals('pending', $parishioner->email_verification_status);
        $this->assertNull($parishioner->email_verified_at);

        Mail::assertSent(ParishionerEmailVerificationMail::class, function ($mail) {
            return $mail->hasTo('general.luna@gmail.com');
        });
    }

    public function test_email_deliverability_service_logic()
    {
        $service = app(EmailDeliverabilityService::class);

        // Valid RFC & Deliverable format
        $result = $service->validateDeliverability('valid.parishioner@gmail.com');
        $this->assertTrue($result['valid']);

        // Invalid RFC format
        $result = $service->validateDeliverability('invalid-format-no-domain');
        $this->assertFalse($result['valid']);

        // Disposable domain
        $this->assertTrue($service->isDisposableDomain('mailinator.com'));
        $this->assertTrue($service->isDisposableDomain('tempmail.com'));
        $this->assertFalse($service->isDisposableDomain('gmail.com'));

        $deliverability = $service->validateDeliverability('fakeuser@mailinator.com');
        $this->assertFalse($deliverability['valid']);
        $this->assertTrue($deliverability['is_disposable']);
        $this->assertStringContainsString('disposable', strtolower($deliverability['reason']));

        // Nonexistent domain mail server check
        $this->assertFalse($service->checkDomainMailRecords('nonexistent-fake-parish-domain-999.org'));

        // Legitimate domain mail server check
        $this->assertTrue($service->checkDomainMailRecords('gmail.com'));
    }

    public function test_registration_generates_six_digit_numeric_verification_code()
    {
        Mail::fake();

        $payload = [
            'name' => 'Six Digit Code Test Member',
            'zone' => 'Zone 2',
            'gkk' => 'San Pedro Chapel',
            'ministry' => 'Readers',
            'pin' => '5566',
            'email' => 'sixdigit.test@gmail.com',
            'phone' => '09171234567',
        ];

        $response = $this->actingAs($this->superAdmin)
            ->postJson('/api/parish/parishioners', $payload);

        $response->assertStatus(200);

        $parishioner = Parishioner::where('email', 'sixdigit.test@gmail.com')->first();
        $this->assertNotNull($parishioner);
        $this->assertNotNull($parishioner->email_verification_token);
        $this->assertMatchesRegularExpression('/^[0-9]{6}$/', $parishioner->email_verification_token);

        Mail::assertSent(ParishionerEmailVerificationMail::class, function ($mail) use ($parishioner) {
            return $mail->verificationCode === $parishioner->email_verification_token;
        });
    }

    public function test_public_verify_code_form_can_be_viewed()
    {
        $response = $this->get('/parish/verify-code');
        $response->assertStatus(200);
        $response->assertSee('Enter Your 6-Digit Code');
    }

    public function test_parishioner_can_verify_email_via_six_digit_code_web_form()
    {
        $parishioner = $this->createParishioner([
            'email' => 'codeweb@gmail.com',
            'email_verification_token' => '784912',
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => now(),
        ]);

        $response = $this->post('/parish/verify-code', [
            'code' => '784912',
            'id_or_email' => 'codeweb@gmail.com',
        ]);

        $response->assertStatus(200);
        $response->assertSee('Email Address Verified!');

        $parishioner->refresh();
        $this->assertEquals('verified', $parishioner->email_verification_status);
        $this->assertNotNull($parishioner->email_verified_at);
        $this->assertEquals('codeweb@gmail.com', $parishioner->email_verified_address);
        $this->assertNull($parishioner->email_verification_token);
    }

    public function test_parishioner_can_verify_email_via_six_digit_code_api()
    {
        $parishioner = $this->createParishioner([
            'email' => 'codeapi@gmail.com',
            'email_verification_token' => '991234',
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => now(),
        ]);

        $response = $this->postJson('/api/parish/verify-code', [
            'code' => '991234',
            'id' => $parishioner->id,
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'result' => 'verified',
            ]);

        $parishioner->refresh();
        $this->assertEquals('verified', $parishioner->email_verification_status);
        $this->assertNotNull($parishioner->email_verified_at);
        $this->assertNull($parishioner->email_verification_token);
    }

    public function test_code_verification_fails_with_invalid_code()
    {
        $parishioner = $this->createParishioner([
            'email' => 'wrongcode@gmail.com',
            'email_verification_token' => '123456',
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => now(),
        ]);

        $response = $this->postJson('/api/parish/verify-code', [
            'code' => '000000',
            'id' => $parishioner->id,
        ]);

        $response->assertStatus(422)
            ->assertJson([
                'success' => false,
                'result' => 'invalid',
            ]);

        $parishioner->refresh();
        $this->assertEquals('pending', $parishioner->email_verification_status);
        $this->assertNull($parishioner->email_verified_at);
    }

    public function test_code_verification_rejects_expired_code()
    {
        $parishioner = $this->createParishioner([
            'email' => 'expiredcode@gmail.com',
            'email_verification_token' => '654321',
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => now()->subHours(49),
        ]);

        $response = $this->postJson('/api/parish/verify-code', [
            'code' => '654321',
            'id' => $parishioner->id,
        ]);

        $response->assertStatus(422)
            ->assertJson([
                'success' => false,
                'result' => 'expired',
            ]);

        $parishioner->refresh();
        $this->assertEquals('expired', $parishioner->email_verification_status);
        $this->assertNull($parishioner->email_verified_at);
    }

    public function test_authenticated_parishioner_can_verify_own_account_in_dashboard_with_six_digit_code()
    {
        $parishioner = $this->createParishioner([
            'email' => 'portal.member@gmail.com',
            'email_verification_token' => '518294',
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => now(),
        ]);

        $parishionerUser = User::factory()->create([
            'name' => $parishioner->name,
            'email' => 'portal.member@gmail.com',
            'role' => 'parishioner',
            'parishioner_id' => $parishioner->id,
            'status' => 'active',
            'email_verified_at' => null,
        ]);
        $parishionerUser->syncRoles(['Parishioner']);

        // Confirm state endpoint does NOT leak the 6-digit code to parishioners
        $stateRes = $this->actingAs($parishionerUser)->getJson('/api/parish/state');
        $stateRes->assertStatus(200);
        $matched = collect($stateRes->json('parishioners'))->firstWhere('id', $parishioner->id);
        $this->assertNull($matched['emailVerificationToken'] ?? null);

        // Wrong code must fail
        $badRes = $this->actingAs($parishionerUser)
            ->postJson('/api/parish/my-email/verify-code', ['code' => '000000']);
        $badRes->assertStatus(422)
            ->assertJson(['success' => false, 'result' => 'invalid']);

        // Correct 6-digit code succeeds
        $okRes = $this->actingAs($parishionerUser)
            ->postJson('/api/parish/my-email/verify-code', ['code' => '518294']);
        $okRes->assertStatus(200)
            ->assertJson([
                'success' => true,
                'result' => 'verified',
                'parishioner' => [
                    'id' => $parishioner->id,
                    'emailVerificationStatus' => 'verified',
                ],
            ]);

        $parishioner->refresh();
        $parishionerUser->refresh();
        $this->assertEquals('verified', $parishioner->email_verification_status);
        $this->assertNotNull($parishioner->email_verified_at);
        $this->assertNull($parishioner->email_verification_token);
        $this->assertNotNull($parishionerUser->email_verified_at);
    }

    public function test_authenticated_parishioner_can_resend_own_verification_code()
    {
        Mail::fake();

        $parishioner = $this->createParishioner([
            'email' => 'resend.self@gmail.com',
            'email_verification_token' => '111222',
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => now()->subMinutes(5),
        ]);

        $parishionerUser = User::factory()->create([
            'name' => $parishioner->name,
            'email' => 'resend.self@gmail.com',
            'role' => 'parishioner',
            'parishioner_id' => $parishioner->id,
            'status' => 'active',
            'email_verified_at' => null,
        ]);
        $parishionerUser->syncRoles(['Parishioner']);

        $response = $this->actingAs($parishionerUser)
            ->postJson('/api/parish/my-email/resend-verification');

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'status' => 'pending',
            ]);

        // Ensure response does not expose the verification token to the parishioner
        $this->assertArrayNotHasKey('emailVerificationToken', $response->json('parishioner') ?? []);

        Mail::assertSent(ParishionerEmailVerificationMail::class, function ($mail) {
            return $mail->hasTo('resend.self@gmail.com');
        });

        // Immediate second resend hits 60-second rate limit
        $throttled = $this->actingAs($parishionerUser)
            ->postJson('/api/parish/my-email/resend-verification');
        $throttled->assertStatus(429);
    }

    public function test_brevo_https_api_mail_transport_delivers_verification_email_over_port_443()
    {
        Http::fake([
            'https://api.brevo.com/v3/smtp/email' => Http::response(['messageId' => '<test-brevo-123@brevo.com>'], 201),
        ]);

        config([
            'mail.default' => 'brevo',
            'services.brevo.key' => 'xkeysib-test-api-key',
            'mail.from.address' => 'vincentanthony.delacruz8@gmail.com',
            'mail.from.name' => 'Our Lady of Fatima Parish',
        ]);

        $parishioner = $this->createParishioner([
            'name' => 'John Paulo Hilaga',
            'email' => 'hilagajohnpaulo83@gmail.com',
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => null,
        ]);

        $service = app(ParishionerVerificationService::class);
        $result = $service->sendVerificationEmail($parishioner);

        $this->assertTrue($result['success']);
        $this->assertEquals('pending', $result['status']);
        $this->assertMatchesRegularExpression('/^[0-9]{6}$/', $result['verification_code']);

        Http::assertSent(function ($request) use ($result) {
            return $request->url() === 'https://api.brevo.com/v3/smtp/email'
                && $request->hasHeader('api-key', 'xkeysib-test-api-key')
                && $request['to'][0]['email'] === 'hilagajohnpaulo83@gmail.com'
                && str_contains($request['subject'], $result['verification_code'])
                && str_contains($request['htmlContent'], $result['verification_code']);
        });
    }

    public function test_google_script_https_mail_transport_delivers_verification_email_over_port_443()
    {
        $fakeUrl = 'https://script.google.com/macros/s/AKfycbTestRelay/exec';

        Http::fake([
            $fakeUrl => Http::response(['ok' => true], 200),
        ]);

        config([
            'mail.default' => 'google_script',
            'services.google_script.url' => $fakeUrl,
            'services.google_script.token' => 'fatima-relay-secret',
            'mail.from.address' => 'vincentanthony.delacruz8@gmail.com',
            'mail.from.name' => 'Our Lady of Fatima Parish',
        ]);

        $parishioner = $this->createParishioner([
            'name' => 'John Paulo Hilaga',
            'email' => 'hilagajohnpaulo83@gmail.com',
            'email_verification_status' => 'pending',
            'email_verification_sent_at' => null,
        ]);

        $service = app(ParishionerVerificationService::class);
        $result = $service->sendVerificationEmail($parishioner);

        $this->assertTrue($result['success']);
        $this->assertEquals('pending', $result['status']);
        $this->assertMatchesRegularExpression('/^[0-9]{6}$/', $result['verification_code']);

        Http::assertSent(function ($request) use ($fakeUrl, $result) {
            return $request->url() === $fakeUrl
                && $request['token'] === 'fatima-relay-secret'
                && $request['to'] === 'hilagajohnpaulo83@gmail.com'
                && str_contains($request['subject'], $result['verification_code'])
                && str_contains($request['htmlBody'], $result['verification_code']);
        });
    }

    public function test_registering_new_parishioner_after_deletion_generates_unique_member_id_and_sends_verification_email()
    {
        Mail::fake();

        $year = date('Y');
        $p1 = $this->createParishioner(['member_id' => "FAT-{$year}-001", 'email' => 'member.one@gmail.com']);
        $p2 = $this->createParishioner(['member_id' => "FAT-{$year}-002", 'email' => 'member.two@gmail.com']);
        $p3 = $this->createParishioner(['member_id' => "FAT-{$year}-003", 'email' => 'member.three@gmail.com']);

        // Delete the middle member so count (2) + 1 === 3, which previously collided with FAT-YYYY-003!
        $p2->delete();

        $response = $this->actingAs($this->superAdmin)->postJson('/api/parish/parishioners', [
            'name' => 'Cyrill Jay Barbadillo',
            'zone' => 'Zone 4',
            'gkk' => 'San Vicente Ferrer, Upper Matti',
            'ministry' => 'Altar Server',
            'pin' => '0000',
            'email' => 'cyrilbarbadillo15@gmail.com',
            'phone' => '09913576329',
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'verification_status' => 'pending',
                'parishioner' => [
                    'name' => 'Cyrill Jay Barbadillo',
                    'memberId' => "FAT-{$year}-004",
                    'emailVerificationStatus' => 'pending',
                ],
            ]);

        $this->assertDatabaseHas('parishioners', [
            'name' => 'Cyrill Jay Barbadillo',
            'member_id' => "FAT-{$year}-004",
            'email' => 'cyrilbarbadillo15@gmail.com',
            'email_verification_status' => 'pending',
        ]);

        // Ensure state returned to dashboard contains the new parishioner with pending status
        $returned = collect($response->json('state.parishioners'))->firstWhere('email', 'cyrilbarbadillo15@gmail.com');
        $this->assertNotNull($returned);
        $this->assertEquals('pending', $returned['emailVerificationStatus']);

        Mail::assertSent(ParishionerEmailVerificationMail::class, function ($mail) {
            return $mail->hasTo('cyrilbarbadillo15@gmail.com');
        });
    }

    public function test_clicking_verify_email_button_behind_https_reverse_proxy_updates_status_from_pending_to_verified()
    {
        $parishioner = $this->createParishioner([
            'email' => 'button.click.verify@gmail.com',
            'email_verification_status' => 'pending',
            'email_verified_at' => null,
        ]);

        $user = User::factory()->create([
            'name' => $parishioner->name,
            'email' => 'button.click.verify@gmail.com',
            'role' => 'servant',
            'parishioner_id' => $parishioner->id,
            'email_verified_at' => null,
        ]);

        $service = app(ParishionerVerificationService::class);
        $signedUrl = $service->generateVerificationUrl($parishioner);

        // Simulate clicking the orange "VERIFY MY EMAIL ADDRESS" button with email client tracking params
        $clickUrl = $signedUrl.'&utm_source=gmail&utm_medium=email';

        $response = $this->get($clickUrl);
        $response->assertStatus(200);
        $response->assertViewIs('emails.verification-result');
        $response->assertViewHas('result', 'verified');

        $parishioner->refresh();
        $user->refresh();
        $this->assertSame('verified', $parishioner->email_verification_status);
        $this->assertNotNull($parishioner->email_verified_at);
        $this->assertNotNull($user->email_verified_at);
    }
}
