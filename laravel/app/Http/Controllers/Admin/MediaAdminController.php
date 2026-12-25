<?php
namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Campaign;
use App\Models\MediaAsset;
use App\Policies\MediaPolicy;
use App\Services\AuditService;
use App\Services\MediaService;
use App\Services\PermissionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\View\View;

class MediaAdminController extends Controller
{
    public function __construct(
        private readonly MediaService $media,
        private readonly AuditService $audit,
        private readonly PermissionService $permissions,
        private readonly MediaPolicy $policy,
    ) {
    }

    public function index(Request $request): View
    {
        $user = $request->user();
        $query = MediaAsset::query()->with(['uploader', 'campaign.translations']);

        // Visibility rules: public files are listable by media:read holders;
        // private files only for their uploader, global media readers, or
        // financial_documents:read holders scoped to the parent campaign.
        $docIds = $user->is_super_admin ? null : $this->permissions->scopedCampaignIds($user, 'financial_documents', 'read');
        $globalMediaRead = $user->is_super_admin || $user->canDo('media', 'read', 'global');
        $query->where(function ($q) use ($user, $docIds, $globalMediaRead) {
            $q->where('visibility', 'public')
                ->orWhere('uploaded_by', $user->id);
            if ($globalMediaRead) {
                $q->orWhere('visibility', 'private');
            } elseif ($docIds !== null && $docIds !== []) {
                $q->orWhere(function ($inner) use ($docIds) {
                    $inner->where('visibility', 'private')->whereIn('campaign_id', $docIds);
                });
            }
        });

        if ($visibility = $request->query('visibility')) {
            $query->where('visibility', $visibility);
        }
        if ($campaignId = $request->query('campaign_id')) {
            $query->where('campaign_id', $campaignId);
        }
        if ($search = trim((string) $request->query('q', ''))) {
            $query->where('original_name', 'LIKE', '%'.$search.'%');
        }

        return view('admin.media.index', [
            'media' => $query->orderByDesc('id')->paginate(30)->withQueryString(),
            'campaigns' => Campaign::query()->with('translations')->orderByDesc('id')->get(),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'visibility' => ['required', 'string', 'in:public,private'],
            'campaign_id' => ['nullable', 'integer', 'exists:campaigns,id'],
            'alt_fa' => ['nullable', 'string', 'max:255'],
            'alt_en' => ['nullable', 'string', 'max:255'],
            'alt_ar' => ['nullable', 'string', 'max:255'],
        ]);

        // Private files attached to a campaign are financial documents.
        if ($data['visibility'] === 'private' && !empty($data['campaign_id'])) {
            $campaign = Campaign::findOrFail($data['campaign_id']);
            if (!$this->permissions->allowsForCampaign($request->user(), 'financial_documents', 'create', $campaign)) {
                if ($this->permissions->allowsForCampaign($request->user(), 'financial_documents', 'read', $campaign)) {
                    abort(403, 'Missing permission: financial_documents:create');
                }
                abort(404);
            }
        }

        $asset = $this->media->store(
            $request->file('file'),
            $data['visibility'],
            isset($data['campaign_id']) ? (int) $data['campaign_id'] : null,
            $request->user(),
            [
                'alt_fa' => $data['alt_fa'] ?? null,
                'alt_en' => $data['alt_en'] ?? null,
                'alt_ar' => $data['alt_ar'] ?? null,
            ]
        );

        if ($asset->visibility === 'private' && $asset->campaign_id !== null) {
            \App\Models\CampaignDocument::create([
                'campaign_id' => $asset->campaign_id,
                'media_id' => $asset->id,
                'title' => $asset->original_name,
                'uploaded_by' => $request->user()->id,
            ]);
        }

        return back()->with('status', 'File uploaded.');
    }

    /** Authorized delivery of (especially private) media. */
    public function download(Request $request, MediaAsset $media): mixed
    {
        if (!$this->policy->download($request->user(), $media)) {
            abort(404);
        }
        if ($media->isPublic()) {
            return redirect()->away($media->publicUrl());
        }
        $disk = Storage::disk($media->disk);
        if (!$disk->exists($media->path)) {
            abort(404);
        }
        $name = $media->original_name ?: basename($media->path);
        return $disk->download($media->path, $name, [
            'Content-Type' => $media->mime,
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function destroy(Request $request, MediaAsset $media): RedirectResponse
    {
        if (!$this->policy->delete($request->user(), $media)) {
            abort(403, 'Missing permission: media:delete');
        }
        $inUse = \App\Models\Campaign::where('cover_media_id', $media->id)->exists()
            || \App\Models\NewsPost::where('cover_media_id', $media->id)->exists()
            || \App\Models\SliderItem::where('media_id', $media->id)->exists()
            || \App\Models\Expense::where('document_media_id', $media->id)->exists()
            || \App\Models\CampaignDocument::where('media_id', $media->id)->exists();
        if ($inUse) {
            return back()->withErrors(['media' => 'This file is in use and cannot be deleted.']);
        }
        $this->media->delete($media);
        return back()->with('status', 'File deleted.');
    }
}
