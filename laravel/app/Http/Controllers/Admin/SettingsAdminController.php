<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Services\AuditService;
use App\Services\SettingsService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class SettingsAdminController extends Controller
{
    /** Localized-map settings edited as fa/en/ar triples. */
    private const LOCALIZED_KEYS = ['siteName', 'tagline', 'heroSlogan', 'address'];

    public function __construct(
        private readonly SettingsService $settings,
        private readonly AuditService $audit,
    ) {
    }

    public function index(): View
    {
        return view('admin.settings.index', [
            'values' => $this->settings->all(),
            'localizedKeys' => self::LOCALIZED_KEYS,
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $rules = [
            'contactEmail' => ['nullable', 'email', 'max:255'],
            'contactPhone' => ['nullable', 'string', 'max:60'],
            'socialLinks' => ['nullable', 'string', 'max:5000'],
        ];
        foreach (self::LOCALIZED_KEYS as $key) {
            foreach (['fa', 'en', 'ar'] as $locale) {
                $rules[$key.'_'.$locale] = ['nullable', 'string', 'max:1000'];
            }
        }
        $data = $request->validate($rules);

        $changed = [];
        foreach (self::LOCALIZED_KEYS as $key) {
            $map = [];
            foreach (['fa', 'en', 'ar'] as $locale) {
                $value = $data[$key.'_'.$locale] ?? null;
                if ($value !== null && $value !== '') {
                    $map[$locale] = $value;
                }
            }
            $this->settings->set($key, $map, $request->user(), true);
            $changed[] = $key;
        }

        $this->settings->set('contactEmail', $data['contactEmail'] ?? null, $request->user(), true);
        $this->settings->set('contactPhone', $data['contactPhone'] ?? null, $request->user(), true);
        $changed[] = 'contactEmail';
        $changed[] = 'contactPhone';

        $socialRaw = trim((string) ($data['socialLinks'] ?? ''));
        if ($socialRaw !== '') {
            $decoded = json_decode($socialRaw, true);
            if (!is_array($decoded)) {
                return back()->withErrors(['socialLinks' => 'Social links must be a valid JSON object.'])->withInput();
            }
            $this->settings->set('socialLinks', $decoded, $request->user(), true);
            $changed[] = 'socialLinks';
        }

        $this->audit->log('settings.updated', 'settings', null, ['keys' => $changed]);
        return back()->with('status', 'Settings saved.');
    }
}
