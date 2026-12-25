# Payment gateway integration

## Rule (non-negotiable)

A donation is marked `successful` **only** after server-side verification of
a valid gateway response. The user's browser returning from the gateway is
never, by itself, proof of payment — that URL proves nothing.

## Current state

No gateway credentials were supplied with this migration, so the payment
layer ships as a **standard interface** with two drivers:

- `null` (default, `PAYMENT_GATEWAY_DRIVER=null`): `NullPaymentGateway`.
  The public donate form creates a `pending` donation with an idempotency
  key and shows "awaiting gateway" status. Callbacks to it are rejected
  with 422 — nothing can succeed without a real gateway.
- `hmac` (`PAYMENT_GATEWAY_DRIVER=hmac`): `HmacPaymentGateway` — an
  HMAC-SHA256 signed callback scheme for gateways (or test harnesses) that
  can sign payloads with a shared secret. Useful for integration testing and
  for providers whose callback format maps onto this shape.

## Interface

`App\Contracts\PaymentGateway`:

```php
interface PaymentGateway {
    public function name(): string;
    public function initiate(Donation $donation): GatewayInitiation; // redirect URL or null
    public function verify(array $payload): GatewayVerificationResult; // authoritative check
}
```

`PaymentService::handleCallback()` is the single entry point:
1. verify signature/authenticity (`Crypto` comparison),
2. load the donation, lock the row,
3. check the callback `reference_code` matches the donation,
4. check the paid amount equals `donation.amount_minor`,
5. check `payment_attempts` for replay (same provider reference already processed),
6. only then set `status=successful` + `confirmed_at`, recording the attempt.

## Connecting a real gateway (e.g. Zibal / ZarinPal / IDPay)

1. Create `app/Services/Payments/<Name>Gateway.php` implementing the interface:
   `initiate()` calls the provider's create-transaction API with
   `amount_minor`, `callbackUrl = route('payments.callback')`, and stores the
   provider track id on the `payment_attempts` row; `verify()` calls the
   provider's verify endpoint server-to-server and compares its authoritative
   amount/status/refNumber.
2. Bind it in `AppServiceProvider` when `PAYMENT_GATEWAY_DRIVER=<name>`.
3. Set `PAYMENT_GATEWAY_DRIVER` + credentials in `.env` (server-side only).
4. Point the provider's callback to `POST /api/v1/payments/callback`
   (CSRF-exempt by middleware group, throttle-limited).

## Idempotency

Public donate submissions carry a client-generated `idempotency_key`
(UUID). Retries/double-clicks return the original donation instead of
creating duplicates. Manual entry in admin generates a fresh key per submit.
