<?php
namespace App\Services;

use App\Models\AuditLog;
use App\Models\Donation;
use App\Models\Expense;
use Dompdf\Dompdf;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Support\Collection;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx as XlsxWriter;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * CSV / XLSX / PDF exports.
 *
 * Notes:
 *  - XLSX via PhpSpreadsheet (full Unicode: Persian/Arabic safe).
 *  - PDF via DomPDF is rendered with English finance-table labels because
 *    DomPDF cannot shape RTL scripts correctly; CSV/XLSX should be preferred
 *    for fa/ar reports. (Documented in docs/SECURITY.md & parity report.)
 *  - Donor PII (phone/email) is included only for callers holding
 *    donations:read_sensitive; exports are always audit-logged by callers.
 */
class ExportService
{
    public function donationsCsv(Collection $donations, bool $includeSensitive): StreamedResponse
    {
        $headers = ['reference_code', 'campaign', 'amount_minor', 'currency', 'method', 'status', 'is_anonymous', 'donor_name', 'created_at'];
        if ($includeSensitive) {
            $headers[] = 'donor_phone';
            $headers[] = 'donor_email';
        }
        return response()->streamDownload(function () use ($donations, $includeSensitive, $headers) {
            $handle = fopen('php://output', 'w');
            fwrite($handle, "\xEF\xBB\xBF"); // UTF-8 BOM for Excel
            fputcsv($handle, $headers);
            foreach ($donations as $donation) {
                $row = [
                    $donation->reference_code,
                    $donation->campaign?->slug,
                    $donation->amount_minor,
                    $donation->currency,
                    $donation->method,
                    $donation->status,
                    $donation->is_anonymous ? '1' : '0',
                    $donation->is_anonymous ? '' : $donation->donor_name,
                    $donation->created_at?->toDateTimeString(),
                ];
                if ($includeSensitive) {
                    $row[] = $donation->donor_phone;
                    $row[] = $donation->donor_email;
                }
                fputcsv($handle, $row);
            }
            fclose($handle);
        }, 'donations.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function donationsXlsx(Collection $donations, bool $includeSensitive): \Illuminate\Http\Response
    {
        $headers = ['reference_code', 'campaign', 'amount_minor', 'currency', 'method', 'status', 'is_anonymous', 'donor_name', 'created_at'];
        if ($includeSensitive) {
            $headers[] = 'donor_phone';
            $headers[] = 'donor_email';
        }
        $rows = $donations->map(function (Donation $donation) use ($includeSensitive) {
            $row = [
                $donation->reference_code,
                $donation->campaign?->slug,
                $donation->amount_minor,
                $donation->currency,
                $donation->method,
                $donation->status,
                $donation->is_anonymous ? '1' : '0',
                $donation->is_anonymous ? '' : $donation->donor_name,
                $donation->created_at?->toDateTimeString(),
            ];
            if ($includeSensitive) {
                $row[] = $donation->donor_phone;
                $row[] = $donation->donor_email;
            }
            return $row;
        })->all();
        return $this->xlsxResponse('donations', $headers, $rows);
    }

    public function expensesXlsx(Collection $expenses): \Illuminate\Http\Response
    {
        $headers = ['id', 'campaign', 'title', 'amount_minor', 'currency', 'status', 'created_by', 'approved_by', 'created_at', 'approved_at'];
        $rows = $expenses->map(fn (Expense $expense) => [
            $expense->id,
            $expense->campaign?->slug,
            $expense->title,
            $expense->amount_minor,
            $expense->currency,
            $expense->status,
            $expense->creator?->email,
            $expense->approver?->email,
            $expense->created_at?->toDateTimeString(),
            $expense->approved_at?->toDateTimeString(),
        ])->all();
        return $this->xlsxResponse('expenses', $headers, $rows);
    }

    public function auditXlsx(Collection $logs): \Illuminate\Http\Response
    {
        $headers = ['id', 'created_at', 'actor_email', 'action', 'entity_type', 'entity_id', 'campaign_id', 'ip_address'];
        $rows = $logs->map(fn (AuditLog $log) => [
            $log->id,
            $log->created_at?->toDateTimeString(),
            $log->actor_email,
            $log->action,
            $log->entity_type,
            $log->entity_id,
            $log->campaign_id,
            $log->ip_address,
        ])->all();
        return $this->xlsxResponse('audit-log', $headers, $rows);
    }

    public function donationsPdf(Collection $donations, bool $includeSensitive): \Illuminate\Http\Response
    {
        $html = '<h1>Donations export</h1><table border="1" cellspacing="0" cellpadding="4">'
            .'<tr><th>Reference</th><th>Campaign</th><th>Amount</th><th>Method</th><th>Status</th><th>Date</th></tr>';
        foreach ($donations as $donation) {
            $html .= '<tr><td>'.e($donation->reference_code).'</td><td>'.e($donation->campaign?->slug ?? '').'</td><td>'
                .e((string) $donation->amount_minor).'</td><td>'.e($donation->method).'</td><td>'
                .e($donation->status).'</td><td>'.e($donation->created_at?->toDateString() ?? '').'</td></tr>';
        }
        $html .= '</table>';
        $pdf = new Dompdf();
        $pdf->loadHtml($html);
        $pdf->setPaper('a4', 'landscape');
        $pdf->render();
        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="donations.pdf"',
        ]);
    }

    private function xlsxResponse(string $name, array $headers, array $rows): \Illuminate\Http\Response
    {
        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Miandar');
        $sheet->fromArray([$headers], null, 'A1');
        if ($rows !== []) {
            $sheet->fromArray($rows, null, 'A2');
        }
        $writer = new XlsxWriter($spreadsheet);
        ob_start();
        $writer->save('php://output');
        $content = (string) ob_get_clean();
        $spreadsheet->disconnectWorksheets();
        return response($content, 200, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => 'attachment; filename="'.$name.'.xlsx"',
        ]);
    }
}
