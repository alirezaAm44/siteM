<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\TranslationJob;
use App\Services\AuditService;
use App\Services\Translation\TranslationService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class TranslationAdminController extends Controller
{
    public function __construct(
        private readonly TranslationService $translations,
        private readonly AuditService $audit,
    ) {
    }

    public function index(Request $request): View
    {
        $query = TranslationJob::query()->with(['creator', 'reviewer'])->latest('id');
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }
        if ($entityType = $request->query('entity_type')) {
            $query->where('entity_type', $entityType);
        }
        return view('admin.translations.index', [
            'jobs' => $query->paginate(25)->withQueryString(),
            'entityTypes' => TranslationService::entityTypes(),
            'aiConfigured' => $this->translations->isConfigured(),
            'provider' => $this->translations->providerName(),
            'preselect' => [
                'entity_type' => $request->query('entity_type'),
                'entity_id' => $request->query('entity_id'),
                'target_locale' => $request->query('target_locale'),
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'entity_type' => ['required', Rule::in(TranslationService::entityTypes())],
            'entity_id' => ['required', 'integer'],
            'target_locale' => ['required', Rule::in(['fa', 'ar', 'en'])],
            'force_overwrite' => ['nullable', 'boolean'],
        ]);

        $force = $request->boolean('force_overwrite');
        if ($force && !$request->user()->canDo('translations', 'force_overwrite_manual', 'global')) {
            abort(403, 'Missing permission: translations:force_overwrite_manual');
        }

        try {
            $job = $this->translations->createAndRunJob(
                $data['entity_type'],
                (int) $data['entity_id'],
                $data['target_locale'],
                $request->user(),
                'fa',
                $force
            );
        } catch (\Illuminate\Validation\ValidationException $e) {
            return back()->withErrors($e->errors())->withInput();
        }

        $message = $job->status === TranslationJob::STATUS_DRAFT
            ? 'Draft translation created. Review it below before approving.'
            : 'Translation job failed: '.($job->error ?? 'unknown error');
        return redirect()->route('admin.translations.index')->with('status', $message);
    }

    public function approve(Request $request, TranslationJob $job): RedirectResponse
    {
        try {
            $this->translations->approveJob($job, $request->user());
        } catch (\Illuminate\Validation\ValidationException $e) {
            return back()->withErrors($e->errors());
        }
        return back()->with('status', 'Translation approved and applied.');
    }

    public function reject(Request $request, TranslationJob $job): RedirectResponse
    {
        $this->translations->rejectJob($job, $request->user());
        return back()->with('status', 'Translation job rejected.');
    }

    public function retry(Request $request, TranslationJob $job): RedirectResponse
    {
        if ($job->status !== TranslationJob::STATUS_FAILED) {
            return back()->withErrors(['job' => 'Only failed jobs can be retried.']);
        }
        $job->forceFill(['status' => TranslationJob::STATUS_PENDING, 'error' => null])->save();
        $this->translations->runJob($job);
        $this->audit->log('translation.job_retried', TranslationJob::class, $job->id);
        return back()->with('status', 'Job retried.');
    }
}
