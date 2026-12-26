<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\SavedFilter;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class SavedFilterController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'module' => ['required', 'string', 'max:50'],
            'name' => ['required', 'string', 'max:120'],
            'filters' => ['required', 'array'],
        ]);
        SavedFilter::updateOrCreate(
            ['user_id' => $request->user()->id, 'module' => $data['module'], 'name' => $data['name']],
            ['filters' => $data['filters']]
        );
        return back()->with('status', 'Filter saved.');
    }

    public function destroy(Request $request, SavedFilter $savedFilter): RedirectResponse
    {
        if ($savedFilter->user_id !== $request->user()->id) {
            abort(404);
        }
        $savedFilter->delete();
        return back()->with('status', 'Filter deleted.');
    }
}
