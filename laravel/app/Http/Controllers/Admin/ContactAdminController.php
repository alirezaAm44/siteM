<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ContactMessage;
use Illuminate\Http\RedirectResponse;
use Illuminate\View\View;

class ContactAdminController extends Controller
{
    public function index(): View
    {
        return view('admin.contact.index', [
            'messages' => ContactMessage::query()->orderByDesc('id')->paginate(25),
        ]);
    }

    public function show(ContactMessage $contactMessage): View
    {
        if (!$contactMessage->is_read) {
            $contactMessage->forceFill(['is_read' => true])->save();
        }
        return view('admin.contact.show', ['message' => $contactMessage]);
    }

    public function destroy(ContactMessage $contactMessage): RedirectResponse
    {
        $contactMessage->delete();
        return redirect()->route('admin.contact.index')->with('status', 'Message deleted.');
    }
}
