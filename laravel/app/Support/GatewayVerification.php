<?php
namespace App\Support;

class GatewayVerification
{
    public function __construct(
        public readonly bool $success,
        public readonly ?string $reference = null,
        public readonly ?int $amountMinor = null,
        public readonly string $message = '',
    ) {
    }

    public static function failed(string $message): self
    {
        return new self(false, null, null, $message);
    }
}
