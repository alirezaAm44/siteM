<?php
namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\View\View;

class LoginController extends Controller
{
    public function __construct(private readonly AuditService $audit)
    {
    }

    public function create(): View
    {
        return view('auth.login');
    }

    public function store(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'string', 'max:1024'],
        ]);

        $email = strtolower($credentials['email']);
        $accountKey = 'login_fail:'.$email.'|'.$request->ip();
        $ipKey = 'login_fail_ip:'.$request->ip();

        // Lockouts (audit F-03 fix): per email+IP AND per IP across accounts.
        if (Cache::get($accountKey, 0) >= 5 || Cache::get($ipKey, 0) >= 30) {
            $this->audit->logAs(null, 'auth.login_locked', ['email' => $email]);
            return back()->withErrors([
                'email' => 'Too many failed attempts. Please try again in 15 minutes.',
            ])->onlyInput('email');
        }

        $user = User::query()->where('email', $email)->first();
        $passwordOk = false;
        if ($user !== null) {
            $passwordOk = Hash::check($credentials['password'], $user->password);
        } else {
            // Dummy verify keeps response timing uniform (anti-enumeration, F-02).
            $dummyHash = Cache::rememberForever(
                'auth.dummy_hash',
                fn () => Hash::make(Str::random(48))
            );
            Hash::check($credentials['password'], $dummyHash);
        }

        if (!$passwordOk || $user === null || !$user->isActive()) {
            Cache::put($accountKey, Cache::get($accountKey, 0) + 1, now()->addMinutes(15));
            Cache::put($ipKey, Cache::get($ipKey, 0) + 1, now()->addMinutes(15));
            $this->audit->logAs($user, 'auth.login_failed', ['email' => $email]);
            return back()->withErrors([
                'email' => 'Invalid email or password.',
            ])->onlyInput('email');
        }

        Cache::forget($accountKey);
        $request->session()->regenerate();
        Auth::login($user, $request->boolean('remember'));
        $user->forceFill(['last_login_at' => now()])->save();
        $request->session()->put('last_activity_at', now()->timestamp);
        $this->audit->logAs($user, 'auth.login');

        if ($user->hasMfaEnabled()) {
            $request->session()->put('mfa_verified', false);
            return redirect()->route('admin.mfa.challenge');
        }
        $request->session()->put('mfa_verified', true);
        return redirect()->intended('/admin');
    }

    public function destroy(Request $request): RedirectResponse
    {
        $user = $request->user();
        if ($user !== null) {
            $this->audit->logAs($user, 'auth.logout');
        }
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        return redirect()->route('admin.login');
    }
}
