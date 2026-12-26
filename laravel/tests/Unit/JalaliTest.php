<?php
namespace Tests\Unit;

use App\Support\Jalali;
use PHPUnit\Framework\TestCase;

class JalaliTest extends TestCase
{
    public function test_known_vectors(): void
    {
        $this->assertSame(['year' => 1403, 'month' => 1, 'day' => 1], Jalali::fromGregorian(2024, 3, 20));
        $this->assertSame(['year' => 1404, 'month' => 1, 'day' => 1], Jalali::fromGregorian(2025, 3, 21));
        $this->assertSame(['year' => 1405, 'month' => 1, 'day' => 1], Jalali::fromGregorian(2026, 3, 21));
        $this->assertSame(['year' => 1405, 'month' => 10, 'day' => 4], Jalali::fromGregorian(2026, 12, 25));
    }

    public function test_leap_year_cycle(): void
    {
        $this->assertTrue(Jalali::isLeap(1403));
        $this->assertFalse(Jalali::isLeap(1404));
        $this->assertFalse(Jalali::isLeap(1405));
        $this->assertTrue(Jalali::isLeap(1408));
    }
}
