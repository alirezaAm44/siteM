<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\Payments\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Server-to-server gateway callback endpoint (stateless API route).
 * Authenticity comes from the gateway signature checked inside
 * PaymentService::handleCallback — any doubt fails closed.
 */
class PaymentCallbackController extends Controller
{
    public function __construct(private readonly PaymentService $payments)
    {
    }

    public function __invoke(Request $request): JsonResponse
    {
        $result = $this->payments->handleCallback($request->all());
        return response()->json([
            'ok' => $result['ok'],
            'message' => $result['message'],
        ], $result['ok'] ? 200 : 422);
    }
}
