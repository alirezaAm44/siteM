<?php
namespace App\Services\Translation;

use App\Contracts\Translator;
use App\Models\Campaign;
use App\Models\ContentPage;
use App\Models\NewsPost;
use App\Models\PublicReport;
use App\Models\TranslationJob;
use App\Models\User;
use App\Services\AuditService;
use App\Services\SanitizeService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Validation\ValidationException;

/**
 * AI translation job lifecycle (parity with the original FR-A8 rules):
 *   fa source → machine draft (status `machine`, not public)
 *   → human review (approve → `machine_reviewed`, or reject)
 *   → applied to the target-locale translation row when approved.
 * Rows locked by a human edit (is_manual_locked) can only be overwritten
 * with the translations:force_overwrite_manual permission.
 * When no provider is configured, jobs fail loudly — nothing is invented.
 */
class TranslationService
{
    /** entity_type => [model class, translation relation, translatable fields] */
    private const ENTITY_MAP = [
        'campaign' => [Campaign::class, 'translations', ['title', 'short_description', 'description']],
        'news' => [NewsPost::class, 'translations', ['title', 'excerpt', 'body']],
        'page' => [ContentPage::class, 'translations', ['title', 'body']],
        'public_report' => [PublicReport::class, 'translations', ['title', 'summary']],
    ];

    private const HTML_FIELDS = ['description', 'body'];

    public function __construct(
        private readonly Translator $translator,
        private readonly AuditService $audit,
        private readonly SanitizeService $sanitizer,
    ) {
    }

    public function isConfigured(): bool
    {
        return !$this->translator instanceof NullTranslator;
    }

    public function providerName(): string
    {
        return $this->translator->name();
    }

    public static function entityTypes(): array
    {
        return array_keys(self::ENTITY_MAP);
    }

    public function resolveEntity(string $entityType, int $entityId): Model
    {
        $config = self::ENTITY_MAP[$entityType] ?? null;
        if ($config === null) {
            throw ValidationException::withMessages(['entity_type' => ['Unknown entity type.']]);
        }
        [$modelClass] = $config;
        return $modelClass::query()->with('translations')->findOrFail($entityId);
    }

    /** Extract the fa source payload for an entity. */
    public function sourcePayload(Model $entity, string $entityType, string $sourceLocale = 'fa'): array
    {
        [, , $fields] = self::ENTITY_MAP[$entityType];
        $row = $entity->translationFor($sourceLocale);
        if ($row === null) {
            throw ValidationException::withMessages([
                'source' => ['Source-locale ('.$sourceLocale.') content does not exist for this item.'],
            ]);
        }
        $payload = [];
        foreach ($fields as $field) {
            $payload[$field] = $row->{$field};
        }
        return $payload;
    }

    public function createAndRunJob(
        string $entityType,
        int $entityId,
        string $targetLocale,
        User $creator,
        string $sourceLocale = 'fa',
        bool $forceOverwrite = false,
    ): TranslationJob {
        if ($targetLocale === $sourceLocale) {
            throw ValidationException::withMessages([
                'target_locale' => ['Target locale must differ from the source locale.'],
            ]);
        }
        $entity = $this->resolveEntity($entityType, $entityId);
        $payload = $this->sourcePayload($entity, $entityType, $sourceLocale);
        $sourceHash = hash('sha256', json_encode($payload, JSON_UNESCAPED_UNICODE) ?: '');
        if ($sourceHash === '') {
            throw ValidationException::withMessages(['source' => ['Could not fingerprint source content.']]);
        }

        $targetRow = $entity->translationFor($targetLocale);
        if ($targetRow !== null && $targetRow->is_manual_locked && !$forceOverwrite) {
            throw ValidationException::withMessages([
                'target_locale' => ['Target translation is locked by a human editor. '
                    .'Use force overwrite (requires the translations:force_overwrite_manual permission).'],
            ]);
        }

        $job = TranslationJob::create([
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'source_locale' => $sourceLocale,
            'target_locale' => $targetLocale,
            'source_hash' => $sourceHash,
            'status' => TranslationJob::STATUS_PENDING,
            'created_by' => $creator->id,
        ]);

        $this->audit->log('translation.job_created', TranslationJob::class, $job->id, [
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'target_locale' => $targetLocale,
        ]);

        return $this->runJob($job, $payload);
    }

    public function runJob(TranslationJob $job, ?array $sourcePayload = null): TranslationJob
    {
        try {
            $payload = $sourcePayload ?? $this->sourcePayload(
                $this->resolveEntity($job->entity_type, (int) $job->entity_id),
                $job->entity_type,
                $job->source_locale
            );
            $translated = [];
            foreach ($payload as $field => $value) {
                if ($value === null || $value === '') {
                    $translated[$field] = $value;
                    continue;
                }
                $translated[$field] = $this->translator->translate(
                    (string) $value,
                    $job->source_locale,
                    $job->target_locale
                );
            }
            $job->translated_payload = $translated;
            $job->provider = $this->translator->name();
            $job->error = null;
            $job->status = TranslationJob::STATUS_DRAFT;
        } catch (TranslationNotConfiguredException $e) {
            $job->status = TranslationJob::STATUS_FAILED;
            $job->error = $e->getMessage();
        } catch (TranslationProviderException $e) {
            $job->status = TranslationJob::STATUS_FAILED;
            $job->error = $e->getMessage();
        }
        $job->save();

        $this->audit->log('translation.job_'.strtolower($job->status), TranslationJob::class, $job->id, [
            'entity_type' => $job->entity_type,
            'entity_id' => $job->entity_id,
            'target_locale' => $job->target_locale,
            'error' => $job->error,
        ]);
        return $job;
    }

    public function approveJob(TranslationJob $job, User $reviewer): TranslationJob
    {
        if ($job->status !== TranslationJob::STATUS_DRAFT) {
            throw ValidationException::withMessages(['job' => ['Only draft jobs can be approved.']]);
        }
        $job->status = TranslationJob::STATUS_APPROVED;
        $job->reviewed_by = $reviewer->id;
        $job->reviewed_at = now();
        $job->save();
        return $this->applyJob($job);
    }

    public function rejectJob(TranslationJob $job, User $reviewer): TranslationJob
    {
        if (!in_array($job->status, [TranslationJob::STATUS_DRAFT, TranslationJob::STATUS_APPROVED], true)) {
            throw ValidationException::withMessages(['job' => ['This job cannot be rejected in its current state.']]);
        }
        $job->status = TranslationJob::STATUS_REJECTED;
        $job->reviewed_by = $reviewer->id;
        $job->reviewed_at = now();
        $job->save();
        $this->audit->log('translation.job_rejected', TranslationJob::class, $job->id, [
            'entity_type' => $job->entity_type,
            'entity_id' => $job->entity_id,
        ]);
        return $job;
    }

    /** Write the approved payload into the target-locale translation row. */
    public function applyJob(TranslationJob $job): TranslationJob
    {
        [, $relation] = self::ENTITY_MAP[$job->entity_type];
        $entity = $this->resolveEntity($job->entity_type, (int) $job->entity_id);
        $payload = (array) $job->translated_payload;

        $attributes = [
            'locale' => $job->target_locale,
            'translation_status' => 'machine_reviewed',
            'is_manual_locked' => false,
        ];
        foreach ($payload as $field => $value) {
            $attributes[$field] = in_array($field, self::HTML_FIELDS, true)
                ? $this->sanitizer->clean($value === null ? null : (string) $value)
                : $value;
        }
        // Title is required by schema: fall back to source title if empty.
        if (empty($attributes['title'] ?? null)) {
            $source = $this->sourcePayload($entity, $job->entity_type, $job->source_locale);
            $attributes['title'] = $source['title'] ?? $job->target_locale;
        }

        $entity->{$relation}()->updateOrCreate(
            ['locale' => $job->target_locale],
            $attributes
        );

        $job->status = TranslationJob::STATUS_APPLIED;
        $job->save();
        $this->audit->log('translation.job_applied', TranslationJob::class, $job->id, [
            'entity_type' => $job->entity_type,
            'entity_id' => $job->entity_id,
            'target_locale' => $job->target_locale,
        ]);
        return $job;
    }
}
