<?php
namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditService;
use App\Services\TotpService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use Illuminate\View\View;

class MfaController extends Controller
{
    public function __construct(
        private readonly TotpService $totp,
        private readonly AuditService $audit,
    ) {
    }

    public function challenge(Request $request): View|RedirectResponse
    {
        $user = $request->user();
        if ($user === null) {
            return redirect()->route('admin.login');
        }
        if (!$user->hasMfaEnabled() || $request->session()->get('mfa_verified') === true) {
            return redirect()->intended('/admin');
        }
        return view('auth.mfa-challenge');
    }

    public function verify(Request $request): RedirectResponse
    {
        $request->validate([
            'code' => ['required', 'string', 'max:64'],
        ]);
        $user = $request->user();
        $mfa = $user?->mfa;
        if ($user === null || $mfa === null || !$mfa->isEnabled()) {
            return redirect()->route('admin.login');
        }

        $code = trim($request->input('code'));
        $secret = Crypt::decryptString($mfa->secret_encrypted);
        $step = $this->totp->verify($secret, $code, now()->timestamp);

        if ($step !== null) {
            if ($this->totp->isStepUsed($user->id, $step)) {
                return back()->withErrors(['code' => 'This code was already used. Please wait for a new one.']);
            }
            $this->totp->markStepUsed($user->id, $step);
            $mfa->forceFill(['last_used_at' => now()])->save();
            return $this->complete($request, $user, 'totp');
        }

        // Backup codes: single-use, stored as SHA-256 hashes.
        $normalized = strtoupper(preg_replace('/[^a-zA-Z0-9]/', '', $code) ?? '');
        $backup = $mfa->backupCodes()
            ->whereNull('used_at')
            ->get()
            ->first(fn ($row) => hash_equals($row->code_hash, hash('sha256', $normalized)));
        if ($backup !== null) {
            $backup->forceFill(['used_at' => now()])->save();
            $mfa->forceFill(['last_used_at' => now()])->save();
            return $this->complete($request, $user, 'backup_code');
        }

        $this->audit->logAs($user, 'auth.mfa_failed');
        return back()->withErrors(['code' => 'Invalid code.']);
    }

    private function complete(Request $request, User $user, string $method): RedirectResponse
    {
        // Regenerate the session id at privilege elevation (fixation defense).
        $request->session()->regenerate();
        $request->session()->put('mfa_verified', true);
        $request->session()->put('last_activity_at', now()->timestamp);
        $this->audit->logAs($user, 'auth.mfa_verified', ['method' => $method]);
        return redirect()->intended('/admin');
    }

    /** MFA setup page (profile area; routes are password-confirmed). */
    public function setup(Request $request): View
    {
        $user = $request->user();
        $mfa = $user->mfa;
        $secret = null;
        $uri = null;
        if ($mfa === null || !$mfa->isEnabled()) {
            $secret = $this->totp->generateSecret();
            $uri = $this->totp->provisioningUri($secret, $user->email);
            $request->session()->put('mfa_setup_secret', $secret);
        }
        return view('auth.mfa-setup', [
            'mfa' => $mfa,
            'setupSecret' => $secret,
            'setupUri' => $uri,
        ]);
    }

    public function enable(Request $request): RedirectResponse
    {
        $request->validate(['code' => ['required', 'string', 'size:6']]);
        $user = $request->user();
        $secret = $request->session()->pull('mfa_setup_secret');
        if (!$secret) {
            return back()->withErrors(['code' => 'Setup session expired. Start again.']);
        }
        $step = $this->totp->verify($secret, $request->input('code'), now()->timestamp);
        if ($step === null) {
            $request->session()->put('mfa_setup_secret', $secret);
            return back()->withErrors(['code' => 'Invalid code.']);
        }
        $codes = [];
        for ($i = 0; $i < 10; $i++) {
            $codes[] = strtoupper(Str::random(10));
        }
        $mfa = $user->mfa()->updateOrCreate(
            ['user_id' => $user->id],
            [
                'secret_encrypted' => Crypt::encryptString($secret),
                'confirmed_at' => now(),
                'enabled_at' => now(),
            ]
        );
        $mfa->backupCodes()->delete();
        foreach ($codes as $code) {
            $mfa->backupCodes()->create([
                'code_hash' => hash('sha256', preg_replace('/[^a-zA-Z0-9]/', '', strtoupper($code)) ?? ''),
            ]);
        }
        $this->totp->markStepUsed($user->id, $step);
        $this->audit->logAs($user, 'auth.mfa_enabled');
        return back()->with('backup_codes', $codes)
            ->with('status', 'Two-factor authentication enabled. Store your backup codes safely.');
    }

    public function disable(Request $request): RedirectResponse
    {
        $request->validate(['code' => ['required', 'string', 'max:64']]);
        $user = $request->user();
        $mfa = $user->mfa;
        if ($mfa === null) {
            return back();
        }
        $secret = Crypt::decryptString($mfa->secret_encrypted);
        $step = $this->totp->verify($secret, $request->input('code'), now()->timestamp);
        if ($step === null) {
            return back()->withErrors(['code' => 'Invalid code.']);
        }
        $mfa->backupCodes()->delete();
        $mfa->delete();
        $this->audit->logAs($user, 'auth.mfa_disabled');
        return back()->with('status', 'Two-factor authentication disabled.');
    }
}
