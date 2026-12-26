<?php
namespace App\Support;

use Carbon\CarbonInterface;
use IntlDateFormatter;

/**
 * Gregorian → Jalali conversion.
 *
 * Primary path uses the intl extension (IntlDateFormatter with the Persian
 * calendar), which matches the official calendar. The fallback is an
 * arithmetic 33-year-cycle implementation anchored at 1403-01-01 =
 * 2024-03-20, accurate for contemporary dates; it only runs when intl is
 * unavailable on the host.
 *
 * fa/ar locales display Jalali dates (parity with the original build);
 * en displays Gregorian ISO dates.
 */
class Jalali
{
    /** Leap-year offsets inside the 33-year Persian cycle. */
    private const LEAP_OFFSETS = [1, 5, 9, 13, 17, 22, 26, 30];

    public static function format(CarbonInterface $date, ?string $locale = null): string
    {
        $locale = $locale ?: app()->getLocale();
        if ($locale === 'en') {
            return $date->format('Y-m-d');
        }
        $result = self::toJalaliString($date);
        return $locale === 'fa' ? self::toPersianDigits($result) : $result;
    }

    public static function toJalaliString(CarbonInterface $date): string
    {
        if (class_exists(IntlDateFormatter::class)) {
            $formatter = new IntlDateFormatter(
                'fa_IR@calendar=persian',
                IntlDateFormatter::SHORT,
                IntlDateFormatter::SHORT,
                'Asia/Tehran',
                IntlDateFormatter::GREGORIAN,
                'yyyy/MM/dd'
            );
            $formatted = $formatter->format($date->getTimestamp());
            if (is_string($formatted) && preg_match('/^\d{4}\/\d{2}\/\d{2}$/', $formatted)) {
                return $formatted;
            }
        }
        $j = self::fromGregorian((int) $date->format('Y'), (int) $date->format('m'), (int) $date->format('d'));
        return sprintf('%04d/%02d/%02d', $j['year'], $j['month'], $j['day']);
    }

    /** @return array{year:int,month:int,day:int} */
    public static function fromGregorian(int $gy, int $gm, int $gd): array
    {
        $days = self::gregorianDayNumber($gy, $gm, $gd);
        $anchorDays = self::gregorianDayNumber(2024, 3, 20); // 1403-01-01
        $diff = $days - $anchorDays;

        $jy = 1403;
        // Walk whole Jalali years from the anchor.
        while ($diff >= (self::isLeap($jy) ? 366 : 365)) {
            $diff -= self::isLeap($jy) ? 366 : 365;
            $jy++;
        }
        while ($diff < 0) {
            $jy--;
            $diff += self::isLeap($jy) ? 366 : 365;
        }

        $monthLengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, self::isLeap($jy) ? 30 : 29];
        $jm = 0;
        while ($jm < 11 && $diff >= $monthLengths[$jm]) {
            $diff -= $monthLengths[$jm];
            $jm++;
        }
        return ['year' => $jy, 'month' => $jm + 1, 'day' => $diff + 1];
    }

    public static function isLeap(int $jy): bool
    {
        $offset = (($jy % 33) + 33) % 33;
        return in_array($offset, self::LEAP_OFFSETS, true);
    }

    public static function toPersianDigits(string $value): string
    {
        return strtr($value, [
            '0' => '۰', '1' => '۱', '2' => '۲', '3' => '۳', '4' => '۴',
            '5' => '۵', '6' => '۶', '7' => '۷', '8' => '۸', '9' => '۹',
        ]);
    }

    /**
     * Days since 0001-01-01 (proleptic Gregorian), monotone increasing.
     * Only differences are used, so the epoch itself is arbitrary.
     */
    private static function gregorianDayNumber(int $y, int $m, int $d): int
    {
        $daysBeforeMonth = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
        $prevYears = $y - 1;
        $days = $prevYears * 365
            + intdiv($prevYears, 4)
            - intdiv($prevYears, 100)
            + intdiv($prevYears, 400)
            + $daysBeforeMonth[$m - 1]
            + $d;
        if ($m > 2 && self::isGregorianLeap($y)) {
            $days++;
        }
        return $days;
    }

    private static function isGregorianLeap(int $y): bool
    {
        return ($y % 4 === 0 && $y % 100 !== 0) || $y % 400 === 0;
    }
}
