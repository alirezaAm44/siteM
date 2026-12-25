<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\MediaAsset;
use App\Models\SliderItem;
use App\Services\AuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class SliderAdminController extends Controller
{
    public function __construct(private readonly AuditService $audit)
    {
    }

    public function index(): View
    {
        return view('admin.slider.index', [
            'items' => SliderItem::query()->with('media')->orderBy('sort_order')->orderBy('id')->get(),
        ]);
    }

    public function create(): View
    {
        return view('admin.slider.form', [
            'item' => new SliderItem(['is_active' => true]),
            'mediaOptions' => $this->mediaOptions(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validateData($request);
        $item = SliderItem::create($data);
        $this->audit->log('slider.created', SliderItem::class, $item->id);
        return redirect()->route('admin.slider.index')->with('status', 'Slide created.');
    }

    public function edit(SliderItem $slider): View
    {
        return view('admin.slider.form', [
            'item' => $slider,
            'mediaOptions' => $this->mediaOptions(),
        ]);
    }

    public function update(Request $request, SliderItem $slider): RedirectResponse
    {
        $slider->update($this->validateData($request));
        $this->audit->log('slider.updated', SliderItem::class, $slider->id);
        return redirect()->route('admin.slider.index')->with('status', 'Slide updated.');
    }

    public function destroy(SliderItem $slider): RedirectResponse
    {
        $slider->delete();
        $this->audit->log('slider.deleted', SliderItem::class, $slider->id);
        return redirect()->route('admin.slider.index')->with('status', 'Slide deleted.');
    }

    private function validateData(Request $request): array
    {
        return $request->validate([
            'media_id' => ['required', 'integer', 'exists:media_assets,id'],
            'link_url' => ['nullable', 'string', 'max:500'],
            'caption_fa' => ['nullable', 'string', 'max:255'],
            'caption_en' => ['nullable', 'string', 'max:255'],
            'caption_ar' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ]) + ['is_active' => $request->boolean('is_active')];
    }

    private function mediaOptions()
    {
        return MediaAsset::query()->where('visibility', 'public')->orderByDesc('id')->take(100)->get();
    }
}
