<?php
namespace Tests\Feature;

use App\Models\MediaAsset;
use App\Models\PermissionGrant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class MediaTest extends TestCase
{
    use RefreshDatabase;

    private User $uploader;
    private User $viewer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->uploader = User::factory()->superAdmin()->create();
        $this->viewer = User::factory()->create();
        PermissionGrant::create([
            'user_id' => $this->viewer->id,
            'resource' => 'media',
            'action' => 'read',
            'scope_type' => 'global',
        ]);
    }

    private function tempUpload(string $contents, string $name): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'upl');
        file_put_contents($path, $contents);
        return new UploadedFile($path, $name, null, null, true);
    }

    private function onePixelPng(): string
    {
        return base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=');
    }

    public function test_text_file_with_png_extension_is_rejected(): void
    {
        $this->actingAs($this->uploader)->post('/admin/media', [
            'file' => $this->tempUpload('definitely not an image', 'evil.png'),
            'visibility' => 'public',
        ])->assertSessionHasErrors('file');

        $this->assertSame(0, MediaAsset::count());
    }

    public function test_html_upload_is_rejected(): void
    {
        $this->actingAs($this->uploader)->post('/admin/media', [
            'file' => $this->tempUpload('<html><script>alert(1)</script></html>', 'page.html'),
            'visibility' => 'public',
        ])->assertSessionHasErrors('file');

        $this->assertSame(0, MediaAsset::count());
    }

    public function test_real_png_upload_succeeds(): void
    {
        $this->skipIfGdCannotDecodePng();
        $this->actingAs($this->uploader)->post('/admin/media', [
            'file' => $this->tempUpload($this->onePixelPng(), 'photo.png'),
            'visibility' => 'public',
        ])->assertSessionHasNoErrors();

        $asset = MediaAsset::query()->firstOrFail();
        $this->assertSame('public', $asset->visibility);
        $this->assertSame('image/png', $asset->mime);
    }

    public function test_private_media_is_not_downloadable_by_other_users(): void
    {
        $this->skipIfGdCannotDecodePng();
        $this->actingAs($this->uploader)->post('/admin/media', [
            'file' => $this->tempUpload($this->onePixelPng(), 'secret.png'),
            'visibility' => 'private',
        ])->assertSessionHasNoErrors();

        $asset = MediaAsset::query()->firstOrFail();

        // Other user (media:read but no document rights) → 404, no oracle.
        $this->actingAs($this->viewer)
            ->get('/admin/media/'.$asset->id.'/download')
            ->assertNotFound();

        // Uploader can download.
        $this->actingAs($this->uploader)
            ->get('/admin/media/'.$asset->id.'/download')
            ->assertOk();
    }

    private function skipIfGdCannotDecodePng(): void
    {
        if (!extension_loaded('gd') || @imagecreatefromstring($this->onePixelPng()) === false) {
            $this->markTestSkipped('GD PNG decode unavailable in this PHP build (check php -m / gd extension).');
        }
    }

    public function test_polyglot_png_payload_is_neutralised(): void
    {
        $this->skipIfGdCannotDecodePng();
        $polyglot = $this->onePixelPng()."\n<?php system(\$_GET['c']); ?>";

        $this->actingAs($this->uploader)->post('/admin/media', [
            'file' => $this->tempUpload($polyglot, 'polyglot.png'),
            'visibility' => 'public',
        ])->assertSessionHasNoErrors();

        $asset = MediaAsset::query()->firstOrFail();
        $stored = \Illuminate\Support\Facades\Storage::disk($asset->disk)->get($asset->path);
        $this->assertStringNotContainsString('<?php', (string) $stored);
        $this->assertStringNotContainsString('system(', (string) $stored);
    }

    public function test_oversize_upload_is_rejected(): void
    {
        $big = UploadedFile::fake()->create('big.png', 10241); // 10241 KB > 10 MB
        $this->actingAs($this->uploader)->post('/admin/media', [
            'file' => $big,
            'visibility' => 'public',
        ])->assertSessionHasErrors('file');

        $this->assertSame(0, MediaAsset::count());
    }
}
