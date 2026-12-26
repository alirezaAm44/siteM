<?php
namespace App\Http\Controllers;

use App\Models\PublicReport;
use Illuminate\View\View;

class PublicReportController extends Controller
{
    public function index(): View
    {
        $reports = PublicReport::query()
            ->published()
            ->with(['translations', 'campaign'])
            ->orderByDesc('published_at')
            ->paginate(12);
        return view('public.reports.index', ['reports' => $reports]);
    }

    public function show(string $locale, string $slug): View
    {
        $report = PublicReport::query()
            ->published()
            ->where('slug', $slug)
            ->with(['translations', 'campaign'])
            ->firstOrFail();

        return view('public.reports.show', ['report' => $report]);
    }
}
