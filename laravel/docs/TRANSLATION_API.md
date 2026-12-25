# AI translation connection

Workflow (unchanged from the original build): admin writes fa → system
creates **draft** en/ar rows → admin reviews → approves → only approved rows
publish. If no API key is configured, jobs fail loudly with an error — the
system never fabricates translations or fake success.

## Configuration

```dotenv
AI_TRANSLATION_DRIVER=            # empty = disabled (NullTranslator)
AI_TRANSLATION_PROVIDER=openai-compatible
AI_TRANSLATION_API_KEY=
AI_TRANSLATION_MODEL=gpt-4o-mini
AI_TRANSLATION_BASE_URL=https://api.openai.com/v1
```

`AI_TRANSLATION_DRIVER=openai-compatible` enables the HTTP client
(`App\Services\Translation\OpenAiCompatibleTranslator`) which speaks the
OpenAI-compatible `/chat/completions` API with a JSON-mode prompt that must
return `{"title": "...", "short_description": "..."}` matching the input shape.

## Flow

1. Admin → Translations → pick entity + target locale → *Create job*.
2. `TranslationService::createJob()` validates the entity, snapshots the fa
   source fields, and calls the provider synchronously (queue is `sync` on
   shared hosting).
3. Result stored in `translation_jobs.translated_payload` with status `draft`.
4. Admin reviews the payload (`<details>` preview) and **Apply**s it, or
   rejects/retries. Apply writes the locale row with
   `translation_status = machine_reviewed` (published only because a human
   approved this job; the row itself remains distinguishable from `manual`).
5. Rows with `is_manual_locked = true` are never overwritten unless the actor
   has `translations:force_overwrite_manual` **and** checks force-overwrite.

## Errors

- Provider not configured → job `failed`, error "Translation provider is not configured".
- HTTP/parse errors → job `failed` with the provider message (sanitised).
- Translation API keys live only in `.env` (server-side), never in the DB or logs.
