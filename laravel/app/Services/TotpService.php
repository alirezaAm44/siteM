<?php
namespace App\Services;

use Illuminate\Support\Facades\Cache;

/**
 * RFC 6238 TOTP (SHA-1, 6 digits, 30 s step) with ±1 step tolerance and a
 * replay guard. Secrets are stored encrypted by callers (Crypt facade) —
 * this service only handles the algorithm and the used-step registry.
 */
class TotpService
{
    private const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    public function generateSecret(): string
    {
        return $this->base32Encode(random_bytes(20));
    }

    public function provisioningUri(string $secret, string $account, string $issuer = 'Miandar'): string
    {
        $label = rawurlencode($issuer).':'.rawurlencode($account);
        $query = http_build_query([
            'secret' => rtrim($secret, '='),
            'issuer' => $issuer,
            'algorithm' => 'SHA1',
            'digits' => 6,
            'period' => 30,
        ]);
        return 'otpauth://totp/'.$label.'?'.$query;
    }

    public function codeAt(string $secret, int $timestamp): string
    {
        $counter = intdiv($timestamp, 30);
        return $this->hotp($secret, $counter);
    }

    public function hotp(string $secret, int $counter): string
    {
        $key = $this->base32Decode($secret);
        $message = pack('J', $counter);
        $hash = hash_hmac('sha1', $message, $key, true);
        $offset = ord($hash[19]) & 0x0F;
        $binary = ((ord($hash[$offset]) & 0x7F) << 24)
            | ((ord($hash[$offset + 1]) & 0xFF) << 16)
            | ((ord($hash[$offset + 2]) & 0xFF) << 8)
            | (ord($hash[$offset + 3]) & 0xFF);
        return str_pad((string) ($binary % 1000000), 6, '0', STR_PAD_LEFT);
    }

    /**
     * Verify a code. Returns the matched time-step on success (for replay
     * tracking) or null on failure. Comparison is constant-time.
     */
    public function verify(string $secret, string $code, int $now): ?int
    {
        $code = preg_replace('/\s+/', '', $code) ?? '';
        if (!preg_match('/^\d{6}$/', $code)) {
            return null;
        }
        $step = intdiv($now, 30);
        foreach ([$step - 1, $step, $step + 1] as $candidate) {
            if ($candidate < 0) {
                continue;
            }
            if (hash_equals($this->hotp($secret, $candidate), $code)) {
                return $candidate;
            }
        }
        return null;
    }

    public function isStepUsed(int $userId, int $step): bool
    {
        return Cache::has($this->usedKey($userId, $step));
    }

    public function markStepUsed(int $userId, int $step): void
    {
        Cache::put($this->usedKey($userId, $step), true, 180);
    }

    private function usedKey(int $userId, int $step): string
    {
        return 'totp_used:'.$userId.':'.$step;
    }

    public function base32Encode(string $data): string
    {
        $bits = '';
        $out = '';
        $length = strlen($data);
        for ($i = 0; $i < $length; $i++) {
            $bits .= str_pad(decbin(ord($data[$i])), 8, '0', STR_PAD_LEFT);
        }
        $bitLength = strlen($bits);
        for ($i = 0; $i < $bitLength; $i += 5) {
            $chunk = substr($bits, $i, 5);
            if (strlen($chunk) < 5) {
                $chunk = str_pad($chunk, 5, '0', STR_PAD_RIGHT);
            }
            $out .= self::ALPHABET[bindec($chunk)];
        }
        $out = str_pad($out, (int) (ceil($length / 5) * 8), '=', STR_PAD_RIGHT);
        return $out;
    }

    public function base32Decode(string $data): string
    {
        $data = strtoupper(rtrim(trim($data), '='));
        $bits = '';
        $length = strlen($data);
        for ($i = 0; $i < $length; $i++) {
            $index = strpos(self::ALPHABET, $data[$i]);
            if ($index === false) {
                continue;
            }
            $bits .= str_pad(decbin($index), 5, '0', STR_PAD_LEFT);
        }
        $bytes = '';
        $bitLength = strlen($bits);
        for ($i = 0; $i + 8 <= $bitLength; $i += 8) {
            $bytes .= chr(bindec(substr($bits, $i, 8)));
        }
        return $bytes;
    }
}
