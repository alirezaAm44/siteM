<?php
namespace App\Http\Controllers;

use App\Models\ContentPage;
use Illuminate\View\View;

class PublicPageController extends Controller
{
    public function show(string $locale, string $slug): View
    {
        $page = ContentPage::query()
            ->where('status', 'published')
            ->where('slug', $slug)
            ->with('translations')
            ->firstOrFail();

        return view('public.page', ['page' => $page]);
    }
}
