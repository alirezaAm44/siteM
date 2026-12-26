<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Admin\Concerns\ManagesTranslations;
use App\Http\Controllers\Controller;
use App\Models\ContentPage;
use App\Services\AuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class PageAdminController extends Controller
{
    use ManagesTranslations;

    private const FIELDS = ['title', 'body', 'meta_title', 'meta_description'];

    public function __construct(private readonly AuditService $audit)
    {
    }

    public function index(): View
    {
        return view('admin.pages.index', [
            'pages' => ContentPage::query()->with('translations')->orderBy('sort_order')->orderBy('id')->get(),
        ]);
    }

    public function create(): View
    {
        return view('admin.pages.form', $this->formData(new ContentPage(['status' => 'draft'])));
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate($this->rules() + $this->translationRules(self::FIELDS));
        $page = ContentPage::create([
            'slug' => $data['slug'],
            'status' => 'draft',
            'sort_order' => (int) ($data['sort_order'] ?? 0),
        ]);
        $this->syncTranslations($page, 'translations', $data, self::FIELDS, ['body']);
        $this->audit->log('page.created', ContentPage::class, $page->id, ['slug' => $page->slug]);
        return redirect()->route('admin.pages.index')->with('status', 'Page created.');
    }

    public function edit(ContentPage $page): View
    {
        $page->load('translations');
        return view('admin.pages.form', $this->formData($page));
    }

    public function update(Request $request, ContentPage $page): RedirectResponse
    {
        $data = $request->validate($this->rules($page) + $this->translationRules(self::FIELDS));
        $page->update([
            'slug' => $data['slug'],
            'sort_order' => (int) ($data['sort_order'] ?? 0),
        ]);
        $this->syncTranslations($page, 'translations', $data, self::FIELDS, ['body']);
        $this->audit->log('page.updated', ContentPage::class, $page->id, ['slug' => $page->slug]);
        return redirect()->route('admin.pages.index')->with('status', 'Page updated.');
    }

    public function publish(Request $request, ContentPage $page): RedirectResponse
    {
        abort_unless($request->user()->canDoAnyScope('pages', 'publish'), 403, 'Missing permission: pages:publish');
        $page->forceFill(['status' => 'published'])->save();
        $this->audit->log('page.published', ContentPage::class, $page->id);
        return back()->with('status', 'Page published.');
    }

    public function unpublish(Request $request, ContentPage $page): RedirectResponse
    {
        abort_unless($request->user()->canDoAnyScope('pages', 'publish'), 403, 'Missing permission: pages:publish');
        $page->forceFill(['status' => 'draft'])->save();
        $this->audit->log('page.unpublished', ContentPage::class, $page->id);
        return back()->with('status', 'Page unpublished.');
    }

    public function destroy(ContentPage $page): RedirectResponse
    {
        $page->delete();
        $this->audit->log('page.deleted', ContentPage::class, $page->id);
        return redirect()->route('admin.pages.index')->with('status', 'Page deleted.');
    }

    private function rules(?ContentPage $page = null): array
    {
        $unique = Rule::unique('content_pages', 'slug');
        if ($page) {
            $unique = $unique->ignore($page->id);
        }
        return [
            'slug' => ['required', 'string', 'max:160', 'regex:/^[a-z0-9\-]+$/', $unique],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ];
    }

    private function formData(ContentPage $page): array
    {
        return [
            'page' => $page,
            'values' => $this->translationFormData($page, self::FIELDS),
        ];
    }
}
