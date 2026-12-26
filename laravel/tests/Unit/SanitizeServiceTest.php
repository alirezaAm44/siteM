<?php
namespace Tests\Unit;

use App\Services\SanitizeService;
use PHPUnit\Framework\TestCase;

class SanitizeServiceTest extends TestCase
{
    private SanitizeService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = new SanitizeService();
    }

    public function test_strips_script_and_event_handlers(): void
    {
        $clean = $this->service->clean('<p onclick="alert(1)">Hi<script>alert(2)</script><img src="https://x.test/a.png" onerror="alert(3)"></p>');
        $this->assertStringNotContainsString('<script', $clean);
        $this->assertStringNotContainsString('onclick', $clean);
        $this->assertStringNotContainsString('onerror', $clean);
        $this->assertStringContainsString('Hi', $clean);
    }

    public function test_strips_javascript_href_and_iframe(): void
    {
        $clean = $this->service->clean('<a href="javascript:alert(1)">x</a><iframe src="https://evil.test"></iframe><a href="https://ok.test">y</a>');
        $this->assertStringNotContainsString('javascript:', $clean);
        $this->assertStringNotContainsString('<iframe', $clean);
        $this->assertStringContainsString('https://ok.test', $clean);
        $this->assertStringContainsString('rel="noopener noreferrer nofollow"', $clean);
    }

    public function test_removes_img_with_unsafe_src(): void
    {
        $clean = $this->service->clean('<img src="JaVaScRiPt:alert(1)" alt="x"><img src="https://ok.test/i.png" alt="y">');
        $this->assertStringNotContainsString('JaVaScRiPt', $clean);
        $this->assertStringContainsString('https://ok.test/i.png', $clean);
    }

    public function test_control_character_smuggling_is_rejected(): void
    {
        $clean = $this->service->clean("<a href=\"java\tscript:alert(1)\">x</a>");
        $this->assertStringNotContainsString('alert(1)</a>', $clean);
        $this->assertStringNotContainsString('href=', $clean);
    }

    public function test_null_and_empty_pass_through(): void
    {
        $this->assertNull($this->service->clean(null));
        $this->assertSame('', $this->service->clean(''));
    }
}
