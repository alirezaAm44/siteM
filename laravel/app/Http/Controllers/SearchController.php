<?php
namespace App\Http\Controllers;

use App\Models\Campaign;
use App\Models\ContentPage;
use App\Models\NewsPost;
use Illuminate\Http\Request;
use Illuminate\View\View;

class SearchController extends Controller
{
    public function __invoke(Request $request): View
    {
        $query = trim((string) $request->query('q', ''));
        $locale = app()->getLocale();

        $campaigns = collect();
        $news = collect();
        $pages = collect();

        if ($query !== '') {
            $term = '%'.$query.'%';
            $campaigns = Campaign::query()
                ->published()
                ->whereHas('translations', fn ($q) => $q->where('title', 'LIKE', $term)->orWhere('short_description', 'LIKE', $term))
                ->with(['translations', 'coverMedia'])
                ->take(10)->get();
            $news = NewsPost::query()
                ->published()
                ->whereHas('translations', fn ($q) => $q->where('title', 'LIKE', $term)->orWhere('excerpt', 'LIKE', $term))
                ->with(['translations', 'coverMedia'])
                ->take(10)->get();
            $pages = ContentPage::query()
                ->where('status', 'published')
                ->whereHas('translations', fn ($q) => $q->where('title', 'LIKE', $term))
                ->with('translations')
                ->take(10)->get();
        }

        return view('public.search', [
            'query' => $query,
            'campaigns' => $campaigns,
            'news' => $news,
            'pages' => $pages,
            'locale' => $locale,
        ]);
    }
}
