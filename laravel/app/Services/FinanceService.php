<?php
namespace App\Services;

use App\Models\Campaign;
use App\Models\Donation;
use App\Models\Expense;
use App\Models\PublicReport;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Finance core (parity with finance.service of the original build):
 *  - campaign balance = successful donations + adjustments − approved expenses
 *  - maker-checker: the creator (and submitter) cannot approve an expense
 *  - gateway callbacks are idempotent: replaying a success is a no-op
 *  - a donation becomes successful ONLY through server-side verification —
 *    never from the browser returning from the gateway page.
 */
class FinanceService
{
    public function __construct(private readonly AuditService $audit)
    {
    }

    /** @return array{donations_count:int,donations_minor:int,expenses_minor:int,adjustments_minor:int,balance_minor:int,currency:string} */
    public function campaignTotals(int $campaignId, ?Carbon $from = null, ?Carbon $to = null): array
    {
        $campaign = Campaign::find($campaignId);
        $currency = $campaign?->currency ?? 'IRR';

        $donations = Donation::query()->where('campaign_id', $campaignId)
            ->where('status', Donation::STATUS_SUCCESSFUL);
        $expenses = Expense::query()->where('campaign_id', $campaignId)
            ->where('status', Expense::STATUS_APPROVED);
        $adjustments = DB::table('financial_adjustments')->where('campaign_id', $campaignId);

        if ($from) {
            $donations->where('created_at', '>=', $from);
            $expenses->where('created_at', '>=', $from);
            $adjustments->where('created_at', '>=', $from);
        }
        if ($to) {
            $donations->where('created_at', '<=', $to);
            $expenses->where('created_at', '<=', $to);
            $adjustments->where('created_at', '<=', $to);
        }

        $donationsMinor = (int) $donations->sum('amount_minor');
        $expensesMinor = (int) $expenses->sum('amount_minor');
        $adjustmentsMinor = (int) $adjustments->sum('amount_minor');

        return [
            'donations_count' => (int) $donations->count(),
            'donations_minor' => $donationsMinor,
            'expenses_minor' => $expensesMinor,
            'adjustments_minor' => $adjustmentsMinor,
            'balance_minor' => $donationsMinor + $adjustmentsMinor - $expensesMinor,
            'currency' => $currency,
        ];
    }

    public function snapshotForReport(PublicReport $report): array
    {
        $from = $report->period_start ? Carbon::parse($report->period_start)->startOfDay() : null;
        $to = $report->period_end ? Carbon::parse($report->period_end)->endOfDay() : null;
        if ($report->campaign_id) {
            return $this->campaignTotals((int) $report->campaign_id, $from, $to);
        }
        // Organisation-wide report: sum across all campaigns in the period.
        $donations = Donation::query()->where('status', Donation::STATUS_SUCCESSFUL);
        $expenses = Expense::query()->where('status', Expense::STATUS_APPROVED);
        $adjustments = DB::table('financial_adjustments');
        foreach ([$donations, $expenses, $adjustments] as $query) {
            if ($from) {
                $query->where('created_at', '>=', $from);
            }
            if ($to) {
                $query->where('created_at', '<=', $to);
            }
        }
        $d = (int) $donations->sum('amount_minor');
        $e = (int) $expenses->sum('amount_minor');
        $a = (int) $adjustments->sum('amount_minor');
        return [
            'donations_count' => (int) $donations->count(),
            'donations_minor' => $d,
            'expenses_minor' => $e,
            'adjustments_minor' => $a,
            'balance_minor' => $d + $a - $e,
            'currency' => 'IRR',
        ];
    }

    /** Record a staff-entered manual donation (immediately successful). */
    public function createManualDonation(array $data, User $recorder): Donation
    {
        return DB::transaction(function () use ($data, $recorder) {
            $idempotencyKey = $data['idempotency_key'] ?? null;
            if ($idempotencyKey) {
                $existing = Donation::query()->where('idempotency_key', $idempotencyKey)->first();
                if ($existing) {
                    return $existing;
                }
            }
            $donation = Donation::create([
                'campaign_id' => $data['campaign_id'],
                'donor_name' => $data['donor_name'] ?? null,
                'donor_phone' => $data['donor_phone'] ?? null,
                'donor_email' => $data['donor_email'] ?? null,
                'amount_minor' => (int) $data['amount_minor'],
                'currency' => $data['currency'] ?? 'IRR',
                'method' => Donation::METHOD_MANUAL,
                'status' => Donation::STATUS_SUCCESSFUL,
                'idempotency_key' => $idempotencyKey,
                'is_anonymous' => (bool) ($data['is_anonymous'] ?? false),
                'note' => $data['note'] ?? null,
                'recorded_by' => $recorder->id,
                'confirmed_at' => now(),
            ]);
            $this->audit->log('donation.recorded_manual', Donation::class, $donation->id, [
                'amount_minor' => $donation->amount_minor,
                'reference_code' => $donation->reference_code,
            ], (int) $donation->campaign_id);
            return $donation;
        });
    }

    /**
     * Mark a gateway donation successful — only ever called after the
     * gateway response/signature has been verified server-side.
     * Idempotent: a duplicate success callback changes nothing.
     */
    public function markDonationSuccessful(Donation $donation, ?string $gatewayRef, string $provider, array $payload = []): Donation
    {
        return DB::transaction(function () use ($donation, $gatewayRef, $provider, $payload) {
            $locked = Donation::query()->whereKey($donation->id)->lockForUpdate()->firstOrFail();
            $locked->attempts()->create([
                'provider' => $provider,
                'amount_minor' => $locked->amount_minor,
                'reference' => $gatewayRef,
                'status' => 'verified',
                'response_payload' => $this->audit->redact($payload),
            ]);
            if ($locked->status !== Donation::STATUS_SUCCESSFUL) {
                $locked->status = Donation::STATUS_SUCCESSFUL;
                $locked->gateway_ref = $gatewayRef ?? $locked->gateway_ref;
                $locked->confirmed_at = now();
                $locked->save();
                $this->audit->log('donation.gateway_verified', Donation::class, $locked->id, [
                    'provider' => $provider,
                    'amount_minor' => $locked->amount_minor,
                ], (int) $locked->campaign_id);
            }
            return $locked;
        });
    }

    public function markDonationFailed(Donation $donation, string $provider, array $payload = []): Donation
    {
        return DB::transaction(function () use ($donation, $provider, $payload) {
            $locked = Donation::query()->whereKey($donation->id)->lockForUpdate()->firstOrFail();
            $locked->attempts()->create([
                'provider' => $provider,
                'amount_minor' => $locked->amount_minor,
                'reference' => $locked->gateway_ref,
                'status' => 'failed',
                'response_payload' => $this->audit->redact($payload),
            ]);
            if ($locked->status === Donation::STATUS_PENDING) {
                $locked->status = Donation::STATUS_FAILED;
                $locked->save();
                $this->audit->log('donation.gateway_failed', Donation::class, $locked->id, [
                    'provider' => $provider,
                ], (int) $locked->campaign_id);
            }
            return $locked;
        });
    }

    public function submitExpense(Expense $expense, User $actor): Expense
    {
        if ($expense->status !== Expense::STATUS_DRAFT && $expense->status !== Expense::STATUS_REJECTED) {
            throw ValidationException::withMessages([
                'expense' => ['Only draft or rejected expenses can be submitted.'],
            ]);
        }
        $expense->status = Expense::STATUS_PENDING;
        $expense->submitted_by = $actor->id;
        $expense->submitted_at = now();
        $expense->save();
        $this->audit->log('expense.submitted', Expense::class, $expense->id, [
            'amount_minor' => $expense->amount_minor,
        ], (int) $expense->campaign_id);
        return $expense;
    }

    public function approveExpense(Expense $expense, User $approver): Expense
    {
        if ($expense->status !== Expense::STATUS_PENDING) {
            throw ValidationException::withMessages([
                'expense' => ['Only pending expenses can be approved.'],
            ]);
        }
        // Maker-checker: creator and submitter can never approve.
        if ((int) $expense->created_by === (int) $approver->id
            || ($expense->submitted_by !== null && (int) $expense->submitted_by === (int) $approver->id)) {
            throw ValidationException::withMessages([
                'expense' => ['You cannot approve your own expense (maker-checker).'],
            ]);
        }
        $expense->status = Expense::STATUS_APPROVED;
        $expense->approved_by = $approver->id;
        $expense->approved_at = now();
        $expense->save();
        $this->audit->log('expense.approved', Expense::class, $expense->id, [
            'amount_minor' => $expense->amount_minor,
        ], (int) $expense->campaign_id);
        return $expense;
    }

    public function rejectExpense(Expense $expense, User $approver, string $reason): Expense
    {
        if ($expense->status !== Expense::STATUS_PENDING) {
            throw ValidationException::withMessages([
                'expense' => ['Only pending expenses can be rejected.'],
            ]);
        }
        $expense->status = Expense::STATUS_REJECTED;
        $expense->approved_by = $approver->id;
        $expense->approved_at = now();
        $expense->rejection_reason = $reason;
        $expense->save();
        $this->audit->log('expense.rejected', Expense::class, $expense->id, [
            'amount_minor' => $expense->amount_minor,
        ], (int) $expense->campaign_id);
        return $expense;
    }

    /** Base query helper for scoped donation lists. */
    public function donationsQuery(?array $campaignIds): Builder
    {
        $query = Donation::query()->with('campaign');
        if ($campaignIds !== null) {
            $query->whereIn('campaign_id', $campaignIds);
        }
        return $query;
    }
}
