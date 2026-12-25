<?php
namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\Donation;
use App\Models\PermissionGrant;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExportTest extends TestCase
{
    use RefreshDatabase;

    private Campaign $campaign;
    private Donation $donation;

    protected function setUp(): void
    {
        parent::setUp();
        $this->campaign = Campaign::create(['slug' => 'export-campaign', 'status' => 'published']);
        $this->donation = Donation::create([
            'campaign_id' => $this->campaign->id,
            'donor_name' => ' اهداکننده تست',
            'donor_phone' => '09120000000',
            'donor_email' => 'donor@test.local',
            'amount_minor' => 123456,
            'status' => 'successful',
            'method' => 'manual',
            'confirmed_at' => now(),
        ]);
    }

    private function financeUser(bool $sensitive): User
    {
        $user = User::factory()->create();
        foreach (['read', 'export'] as $action) {
            PermissionGrant::create([
                'user_id' => $user->id,
                'resource' => 'donations',
                'action' => $action,
                'scope_type' => 'global',
            ]);
        }
        if ($sensitive) {
            PermissionGrant::create([
                'user_id' => $user->id,
                'resource' => 'donations',
                'action' => 'read_sensitive',
                'scope_type' => 'global',
            ]);
        }
        return $user;
    }

    public function test_csv_export_masks_sensitive_fields_by_default(): void
    {
        $user = $this->financeUser(false);
        $response = $this->actingAs($user)->get('/admin/donations/export?format=csv');
        $response->assertOk();
        $content = $response->streamedContent();
        $this->assertStringContainsString($this->donation->reference_code, $content);
        $this->assertStringNotContainsString('09120000000', $content);
        $this->assertStringNotContainsString('donor@test.local', $content);
    }

    public function test_csv_export_includes_sensitive_with_permission(): void
    {
        $user = $this->financeUser(true);
        $response = $this->actingAs($user)->get('/admin/donations/export?format=csv');
        $response->assertOk();
        $this->assertStringContainsString('09120000000', $response->streamedContent());
    }

    public function test_export_requires_export_permission(): void
    {
        $user = User::factory()->create();
        PermissionGrant::create([
            'user_id' => $user->id,
            'resource' => 'donations',
            'action' => 'read',
            'scope_type' => 'global',
        ]);
        $this->actingAs($user)->get('/admin/donations/export?format=csv')->assertForbidden();
    }

    public function test_xlsx_and_pdf_exports(): void
    {
        $user = $this->financeUser(false);

        if (!class_exists(\PhpOffice\PhpSpreadsheet\Spreadsheet::class)) {
            $this->markTestSkipped('PhpSpreadsheet not installed.');
        }
        $xlsx = $this->actingAs($user)->get('/admin/donations/export?format=xlsx');
        $xlsx->assertOk();
        $this->assertStringContainsString('spreadsheetml', $xlsx->headers->get('Content-Type') ?? '');

        if (!class_exists(\Barryvdh\DomPDF\Facade\Pdf::class)) {
            $this->markTestSkipped('DomPDF not installed.');
        }
        $pdf = $this->actingAs($user)->get('/admin/donations/export?format=pdf');
        $pdf->assertOk();
        $this->assertStringStartsWith('%PDF', $pdf->getContent());
    }
}
