<?php
namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;

class AuditService
{
    /** Keys whose values must never reach the audit log (audit finding F-06). */
    private const SECRET_KEY_FRAGMENTS = [
        'password', 'token', 'secret', 'code', 'otp', 'authorization', 'cookie', 'key',
    ];

    public function log(
        string $action,
        ?string $entityType = null,
        $entityId = null,
        array $metadata = [],
        ?int $campaignId = null
    ): AuditLog {
        $actor = $this->actor();
        return AuditLog::create([
            'actor_user_id' => $actor?->id,
            'actor_email' => $actor?->email,
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => $entityId !== null ? (int) $entityId : null,
            'campaign_id' => $campaignId,
            'metadata' => $this->redact($metadata),
            'ip_address' => request()->ip(),
            'user_agent' => $this->userAgent(),
        ]);
    }

    public function logAs(?User $actor, string $action, array $metadata = [], ?int $campaignId = null): AuditLog
    {
        return AuditLog::create([
            'actor_user_id' => $actor?->id,
            'actor_email' => $actor?->email,
            'action' => $action,
            'metadata' => $this->redact($metadata),
            'campaign_id' => $campaignId,
            'ip_address' => request()->ip(),
            'user_agent' => $this->userAgent(),
        ]);
    }

    /** Recursively replace values of secret-looking keys with [redacted]. */
    public function redact(array $data): array
    {
        $out = [];
        foreach ($data as $key => $value) {
            $lower = strtolower((string) $key);
            $isSecret = false;
            foreach (self::SECRET_KEY_FRAGMENTS as $fragment) {
                if (str_contains($lower, $fragment)) {
                    $isSecret = true;
                    break;
                }
            }
            if ($isSecret && !in_array($key, ['reference_code', 'campaign_code'], true)) {
                $out[$key] = '[redacted]';
            } elseif (is_array($value)) {
                $out[$key] = $this->redact($value);
            } else {
                $out[$key] = $value;
            }
        }
        return $out;
    }

    private function actor(): ?User
    {
        $user = request()->user();
        return $user instanceof User ? $user : null;
    }

    private function userAgent(): string
    {
        /** @var Request $request */
        $request = request();
        return substr((string) $request->userAgent(), 0, 512);
    }
}
