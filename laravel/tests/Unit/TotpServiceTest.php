<?php
namespace Tests\Unit;

use App\Services\TotpService;
use PHPUnit\Framework\TestCase;

class TotpServiceTest extends TestCase
{
    public function test_rfc_6238_vectors(): void
    {
        $totp = new TotpService();
        // Base32 of ASCII "12345678901234567890" (RFC 4226/6238 test secret).
        $secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
        $this->assertSame('287082', $totp->codeAt($secret, 59));
        $this->assertSame('081804', $totp->codeAt($secret, 1111111109));
        $this->assertSame('005924', $totp->codeAt($secret, 1234567890));
    }

    public function test_hotp_rfc_4226_counter_zero(): void
    {
        $totp = new TotpService();
        $secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
        $this->assertSame('755224', $totp->hotp($secret, 0));
    }

    public function test_verify_window_and_rejection(): void
    {
        $totp = new TotpService();
        $secret = $totp->generateSecret();
        $now = 1700000000;
        $code = $totp->codeAt($secret, $now);
        $this->assertNotNull($totp->verify($secret, $code, $now));
        $this->assertNotNull($totp->verify($secret, $totp->codeAt($secret, $now - 30), $now));
        $this->assertNotNull($totp->verify($secret, $totp->codeAt($secret, $now + 30), $now));
        $this->assertNull($totp->verify($secret, $totp->codeAt($secret, $now + 90), $now));
        $this->assertNull($totp->verify($secret, '000000', $now));
        $this->assertNull($totp->verify($secret, 'abcdef', $now));
    }

    public function test_base32_roundtrip(): void
    {
        $totp = new TotpService();
        $raw = random_bytes(20);
        $encoded = $totp->base32Encode($raw);
        $this->assertSame($raw, $totp->base32Decode($encoded));
    }
}
