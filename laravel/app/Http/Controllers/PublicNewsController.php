<?php
namespace App\Http\Controllers;

use App\Models\NewsPost;
use Illuminate\View\View;

class PublicNewsController extends Controller
{
    public function index(): View
    {
        $posts = NewsPost::query()
            ->published()
            ->with(['translations', 'coverMedia'])
            ->orderByDesc('published_at')
            ->paginate(9);
        return view('public.news.index', ['posts' => $posts]);
    }

    public function show(string $locale, string $slug): View
    {
        $post = NewsPost::query()
            ->published()
            ->where('slug', $slug)
            ->with(['translations', 'coverMedia', 'author'])
            ->firstOrFail();

        $related = NewsPost::query()
            ->published()
            ->whereKeyNot($post->id)
            ->with(['translations', 'coverMedia'])
            ->orderByDesc('published_at')
            ->take(3)
            ->get();

        return view('public.news.show', [
            'post' => $post,
            'related' => $related,
        ]);
    }
}
