<?php
namespace Tests\Feature;

use App\Models\User;
use App\Models\UserMfa;
use App\Services\TotpService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(string $password = 'secret-password-123'): User
    {
        return User::factory()->create([
            'email' => 'admin@test.local',
            'password' => Hash::make($password),
        ]);
    }

    public function test_successful_login_and_logout(): void
    {
        $this->makeUser();
        $this->post('/admin/login', [
            'email' => 'admin@test.local',
            'password' => 'secret-password-123',
        ])->assertRedirect('/admin');

        $this->get('/admin')->assertOk();

        $this->post('/admin/logout')->assertRedirect('/admin/login');
        $this->get('/admin')->assertRedirect('/admin/login');
    }

    public function test_wrong_password_generic_error(): void
    {
        $this->makeUser();
        $this->post('/admin/login', [
            'email' => 'admin@test.local',
            'password' => 'wrong-password',
        ])->assertSessionHasErrors('email');

        $response = $this->post('/admin/login', [
            'email' => 'nobody@test.local',
            'password' => 'whatever-12345',
        ]);
        $errors = session('errors');
        $this->assertNotNull($errors);
        $this->assertSame('Invalid email or password.', $errors->first('email'));
    }

    public function test_lockout_after_five_failures(): void
    {
        $this->makeUser();
        for ($i = 0; $i < 5; $i++) {
            $this->post('/admin/login', [
                'email' => 'admin@test.local',
                'password' => 'wrong-'.$i,
            ]);
        }
        $this->post('/admin/login', [
            'email' => 'admin@test.local',
            'password' => 'secret-password-123',
        ])->assertSessionHasErrors('email');
        $this->assertStringContainsString(
            'Too many failed attempts',
            session('errors')->first('email')
        );
    }

    public function test_disabled_user_cannot_login(): void
    {
        User::factory()->disabled()->create([
            'email' => 'off@test.local',
            'password' => Hash::make('secret-password-123'),
        ]);
        $this->post('/admin/login', [
            'email' => 'off@test.local',
            'password' => 'secret-password-123',
        ])->assertSessionHasErrors('email');
    }

    public function test_mfa_challenge_flow_and_replay_guard(): void
    {
        $user = $this->makeUser();
        $totp = new TotpService();
        $secret = $totp->generateSecret();
        UserMfa::create([
            'user_id' => $user->id,
            'secret_encrypted' => Crypt::encryptString($secret),
            'confirmed_at' => now(),
            'enabled_at' => now(),
        ]);

        $this->post('/admin/login', [
            'email' => 'admin@test.local',
            'password' => 'secret-password-123',
        ])->assertRedirect(route('admin.mfa.challenge'));

        $this->get('/admin')->assertRedirect(route('admin.mfa.challenge'));

        $this->post('/admin/mfa', ['code' => '000000'])
            ->assertSessionHasErrors('code');

        $code = $totp->codeAt($secret, now()->timestamp);
        $this->post('/admin/mfa', ['code' => $code])
            ->assertRedirect('/admin');
        $this->get('/admin')->assertOk();

        // Replay: log out, log in again, reuse the same code.
        $this->post('/admin/logout');
        $this->post('/admin/login', [
            'email' => 'admin@test.local',
            'password' => 'secret-password-123',
        ]);
        $this->post('/admin/mfa', ['code' => $code])
            ->assertSessionHasErrors('code');
    }

    public function test_password_reset_flow_invalidates_sessions(): void
    {
        $user = $this->makeUser('old-password-12345');
        $token = Password::broker()->createToken($user);

        DB::table('sessions')->insert([
            'id' => 'existing-session-id',
            'user_id' => $user->id,
            'payload' => 'x',
            'last_activity' => now()->timestamp,
        ]);

        $this->post('/admin/password/reset', [
            'token' => $token,
            'email' => $user->email,
            'password' => 'new-password-67890',
            'password_confirmation' => 'new-password-67890',
        ])->assertRedirect(route('admin.login'));

        $this->assertTrue(Hash::check('new-password-67890', $user->fresh()->password));
        $this->assertDatabaseMissing('sessions', ['id' => 'existing-session-id']);
    }

    public function test_session_cookie_is_httponly(): void
    {
        $this->makeUser();
        $response = $this->post('/admin/login', [
            'email' => 'admin@test.local',
            'password' => 'secret-password-123',
        ]);
        $cookies = collect($response->headers->getCookies());
        $cookie = $cookies->first(fn ($c) => $c->getName() === config('session.cookie')) ?? $cookies->first();
        $this->assertNotNull($cookie);
        $this->assertTrue($cookie->isHttpOnly());
    }
}
