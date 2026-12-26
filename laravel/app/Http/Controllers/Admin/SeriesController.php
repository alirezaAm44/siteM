<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\CampaignSeries;
use App\Services\AuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class SeriesController extends Controller
{
    public function __construct(private readonly AuditService $audit)
    {
    }

    public function index(): View
    {
        return view('admin.series.index', [
            'series' => CampaignSeries::query()->orderBy('sort_order')->orderBy('id')->get(),
        ]);
    }

    public function create(): View
    {
        return view('admin.series.form', ['series' => new CampaignSeries(['is_active' => true])]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validateData($request);
        $series = CampaignSeries::create($data);
        $this->audit->log('series.created', CampaignSeries::class, $series->id, ['slug' => $series->slug]);
        return redirect()->route('admin.series.index')->with('status', 'Series created.');
    }

    public function edit(CampaignSeries $series): View
    {
        return view('admin.series.form', ['series' => $series]);
    }

    public function update(Request $request, CampaignSeries $series): RedirectResponse
    {
        $series->update($this->validateData($request, $series));
        $this->audit->log('series.updated', CampaignSeries::class, $series->id, ['slug' => $series->slug]);
        return redirect()->route('admin.series.index')->with('status', 'Series updated.');
    }

    public function destroy(CampaignSeries $series): RedirectResponse
    {
        if ($series->campaigns()->exists()) {
            return back()->withErrors(['series' => 'This series still has campaigns and cannot be deleted.']);
        }
        $series->delete();
        $this->audit->log('series.deleted', CampaignSeries::class, $series->id, ['slug' => $series->slug]);
        return redirect()->route('admin.series.index')->with('status', 'Series deleted.');
    }

    private function validateData(Request $request, ?CampaignSeries $series = null): array
    {
        $unique = \Illuminate\Validation\Rule::unique('campaign_series', 'slug');
        if ($series) {
            $unique = $unique->ignore($series->id);
        }
        return $request->validate([
            'slug' => ['required', 'string', 'max:120', 'regex:/^[a-z0-9\-]+$/', $unique],
            'name_fa' => ['required', 'string', 'max:255'],
            'name_en' => ['nullable', 'string', 'max:255'],
            'name_ar' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]) + ['is_active' => $request->boolean('is_active')];
    }
}
