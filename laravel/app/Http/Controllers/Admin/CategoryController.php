<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Services\AuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class CategoryController extends Controller
{
    public function __construct(private readonly AuditService $audit)
    {
    }

    public function index(): View
    {
        return view('admin.categories.index', [
            'categories' => Category::query()->orderBy('sort_order')->orderBy('id')->get(),
        ]);
    }

    public function create(): View
    {
        return view('admin.categories.form', ['category' => new Category(['is_active' => true])]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validateData($request);
        $category = Category::create($data);
        $this->audit->log('category.created', Category::class, $category->id, ['slug' => $category->slug]);
        return redirect()->route('admin.categories.index')->with('status', 'Category created.');
    }

    public function edit(Category $category): View
    {
        return view('admin.categories.form', ['category' => $category]);
    }

    public function update(Request $request, Category $category): RedirectResponse
    {
        $category->update($this->validateData($request, $category));
        $this->audit->log('category.updated', Category::class, $category->id, ['slug' => $category->slug]);
        return redirect()->route('admin.categories.index')->with('status', 'Category updated.');
    }

    public function destroy(Category $category): RedirectResponse
    {
        if ($category->campaigns()->exists()) {
            return back()->withErrors(['category' => 'This category still has campaigns and cannot be deleted.']);
        }
        $category->delete();
        $this->audit->log('category.deleted', Category::class, $category->id, ['slug' => $category->slug]);
        return redirect()->route('admin.categories.index')->with('status', 'Category deleted.');
    }

    private function validateData(Request $request, ?Category $category = null): array
    {
        $unique = \Illuminate\Validation\Rule::unique('categories', 'slug');
        if ($category) {
            $unique = $unique->ignore($category->id);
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
