<?php
namespace Tests\Unit;

use App\Support\Money;
use PHPUnit\Framework\TestCase;

class MoneyTest extends TestCase
{
    public function test_english_format(): void
    {
        $this->assertSame('1,234,500 IRR', Money::format(1234500, 'en'));
    }

    public function test_persian_format_uses_persian_digits_and_rial_suffix(): void
    {
        $formatted = Money::format(1234500, 'fa');
        $this->assertStringContainsString('ریال', $formatted);
        // Persian thousands separators (٬) sit between digits, so compare
        // against the separator-free digit sequence.
        $digitsOnly = str_replace(['٬', ',', ' '], '', $formatted);
        $this->assertStringContainsString('۱۲۳۴۵۰۰', $digitsOnly);
    }
}
