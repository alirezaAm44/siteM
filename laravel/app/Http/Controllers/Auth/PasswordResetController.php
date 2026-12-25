<?php
namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Services\AuditService;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\View\View;

class PasswordResetController extends Controller
{
    public function __construct(private readonly AuditService $audit)
    {
    }

    public function forgot(): View
    {
        return view('auth.password-forgot');
    }

    public function sendLink(Request $request): RedirectResponse
    {
        $request->validate(['email' => ['required', 'email', 'max:255']]);
        // Always respond identically (anti-enumeration).
        Password::broker()->sendResetLink($request->only('email'));
        return back()->with('status', 'If an account exists for that email, a reset link has been sent.');
    }

    public function resetForm(Request $request, string $token): View
    {
        return view('auth.password-reset', [
            'token' => $token,
            'email' => $request->query('email', ''),
        ]);
    }

    public function reset(Request $request): RedirectResponse
    {
        $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:12', 'confirmed'],
        ]);

        $status = Password::broker()->reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function ($user, $password) {
                $user->forceFill([
                    'password' => $password,
                    'remember_token' => Str::random(60),
                ])->save();
                // Invalidate every existing server-side session for this user.
                \Illuminate\Support\Facades\DB::table('sessions')
                    ->where('user_id', $user->id)->delete();
                event(new PasswordReset($user));
            }
        );

        if ($status === Password::PASSWORD_RESET) {
            $this->audit->logAs(null, 'auth.password_reset_completed', ['email' => $request->input('email')]);
            return redirect()->route('admin.login')->with('status', 'Password updated. Please sign in.');
        }
        return back()->withErrors(['email' => __('passwords.'.$status)])->onlyInput('email');
    }
}
