<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Admin\Concerns\ManagesTranslations;
use App\Http\Controllers\Controller;
use App\Models\MediaAsset;
use App\Models\NewsPost;
use App\Services\AuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class NewsAdminController extends Controller
{
    use ManagesTranslations;

    private const FIELDS = ['title', 'excerpt', 'body', 'meta_title', 'meta_description'];

    public function __construct(private readonly AuditService $audit)
    {
    }

    public function index(): View
    {
        return view('admin.news.index', [
            'posts' => NewsPost::query()->with('translations')->orderByDesc('id')->paginate(20),
        ]);
    }

    public function create(): View
    {
        return view('admin.news.form', $this->formData(new NewsPost(['status' => NewsPost::STATUS_DRAFT])));
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate($this->rules() + $this->translationRules(self::FIELDS));
        $post = NewsPost::create([
            'slug' => $data['slug'],
            'status' => NewsPost::STATUS_DRAFT,
            'cover_media_id' => $data['cover_media_id'] ?? null,
            'author_id' => $request->user()->id,
        ]);
        $this->syncTranslations($post, 'translations', $data, self::FIELDS, ['body']);
        $this->audit->log('news.created', NewsPost::class, $post->id, ['slug' => $post->slug]);
        return redirect()->route('admin.news.index')->with('status', 'News post created.');
    }

    public function edit(NewsPost $news): View
    {
        $news->load('translations');
        return view('admin.news.form', $this->formData($news));
    }

    public function update(Request $request, NewsPost $news): RedirectResponse
    {
        $data = $request->validate($this->rules($news) + $this->translationRules(self::FIELDS));
        $news->update([
            'slug' => $data['slug'],
            'cover_media_id' => $data['cover_media_id'] ?? null,
        ]);
        $this->syncTranslations($news, 'translations', $data, self::FIELDS, ['body']);
        $this->audit->log('news.updated', NewsPost::class, $news->id, ['slug' => $news->slug]);
        return redirect()->route('admin.news.index')->with('status', 'News post updated.');
    }

    public function publish(Request $request, NewsPost $news): RedirectResponse
    {
        abort_unless($request->user()->canDoAnyScope('news', 'publish'), 403, 'Missing permission: news:publish');
        $news->forceFill([
            'status' => NewsPost::STATUS_PUBLISHED,
            'published_at' => $news->published_at ?? now(),
        ])->save();
        $this->audit->log('news.published', NewsPost::class, $news->id);
        return back()->with('status', 'News published.');
    }

    public function unpublish(Request $request, NewsPost $news): RedirectResponse
    {
        abort_unless($request->user()->canDoAnyScope('news', 'publish'), 403, 'Missing permission: news:publish');
        $news->forceFill(['status' => NewsPost::STATUS_DRAFT])->save();
        $this->audit->log('news.unpublished', NewsPost::class, $news->id);
        return back()->with('status', 'News unpublished.');
    }

    public function destroy(NewsPost $news): RedirectResponse
    {
        $news->delete();
        $this->audit->log('news.deleted', NewsPost::class, $news->id);
        return redirect()->route('admin.news.index')->with('status', 'News post deleted.');
    }

    private function rules(?NewsPost $post = null): array
    {
        $unique = Rule::unique('news_posts', 'slug');
        if ($post) {
            $unique = $unique->ignore($post->id);
        }
        return [
            'slug' => ['required', 'string', 'max:160', 'regex:/^[a-z0-9\-]+$/', $unique],
            'cover_media_id' => ['nullable', 'integer', 'exists:media_assets,id'],
        ];
    }

    private function formData(NewsPost $post): array
    {
        return [
            'post' => $post,
            'mediaOptions' => MediaAsset::query()->where('visibility', 'public')->orderByDesc('id')->take(100)->get(),
            'values' => $this->translationFormData($post, self::FIELDS),
        ];
    }
}
