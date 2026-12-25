<?php
namespace App\Support;

/**
 * Amounts are stored as integer minor units (Rials for IRR). This helper
 * formats them for display with locale-appropriate grouping/digits.
 */
class Money
{
    public static function format(int $minor, ?string $locale = null, string $currency = 'IRR'): string
    {
        $locale = $locale ?: app()->getLocale();
        $grouped = number_format($minor, 0, '.', ',');
        if ($locale === 'fa') {
            $grouped = strtr($grouped, [',' => '٬']);
            return Jalali::toPersianDigits($grouped).' ریال';
        }
        if ($locale === 'ar') {
            return $grouped.' ريال';
        }
        return $grouped.' '.$currency;
    }

    public static function compact(int $minor, ?string $locale = null): string
    {
        $locale = $locale ?: app()->getLocale();
        if ($minor >= 1000000000) {
            $value = $minor / 1000000000;
            $suffix = $locale === 'fa' ? ' میلیارد' : ($locale === 'ar' ? ' مليار' : 'B');
        } elseif ($minor >= 1000000) {
            $value = $minor / 1000000;
            $suffix = $locale === 'fa' ? ' میلیون' : ($locale === 'ar' ? ' مليون' : 'M');
        } else {
            return self::format($minor, $locale);
        }
        $text = rtrim(rtrim(number_format($value, 1, '.', ''), '0'), '.');
        if ($locale === 'fa') {
            $text = Jalali::toPersianDigits($text);
        }
        return $text.$suffix;
    }
}
