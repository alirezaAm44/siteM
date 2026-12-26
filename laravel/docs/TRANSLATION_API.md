# AI translation connection

Workflow (unchanged from the original build): admin writes fa → system
creates **draft** en/ar rows → admin reviews → approves → only approved rows
publish. If no provider is configured, jobs fail loudly with an error — the
system never fabricates translations or fake success.

All drivers implement `App\Contracts\Translator` and are interchangeable via
`AI_TRANSLATION_DRIVER` in `.env` — no code change needed on the host.

## Drivers

| Driver (`AI_TRANSLATION_DRIVER`) | Provider | Cost | fa/ar/en | Runs on cPanel? |
|---|---|---|---|---|
| `null` (default) | none | free (disabled) | — | yes |
| `google` | Google Cloud Translation (Basic/v2) | **first 500,000 chars/month free** ($10 credit), then $20/1M chars | all direct | yes (plain HTTPS call) |
| `azure` | Azure AI Translator **F0 free tier** | **2,000,000 chars/month free, no expiry**; over-cap requests are refused, never billed | all direct | yes (plain HTTPS call) |
| `libretranslate` | self-hosted LibreTranslate (Argos, offline) | free after your server cost | fa/en direct; fa→ar pivots via en | **no** — Python service, run it on your own server |
| `openai` | OpenAI-compatible chat API | per-token | all | yes |

### Google (simplest free option for this site)

1. Google Cloud Console → enable **Cloud Translation API** on a project.
   Billing must be enabled (a card is required) even though the first
   500,000 characters/month are free — Google applies it as a $10 credit.
2. Create an API key (restrict it to the Translation API).
3. Set a **daily quota cap** (IAM & Admin → Quotas → characters/day) so
   spending can never run away: e.g. 20,000 chars/day ≈ 600k/month worst
   case, i.e. close to the free allowance.
4. `.env`: `AI_TRANSLATION_DRIVER=google`, `AI_TRANSLATION_GOOGLE_API_KEY=…`.

For a charity site (translation only happens when an admin clicks
"create job", and texts are short), 500k chars/month is normally far more
than enough: 2M characters ≈ 300k words.

### Azure F0 (largest free allowance)

1. Azure portal → create a **Translator** resource, pricing tier **F0**.
2. `.env`: `AI_TRANSLATION_DRIVER=azure`, `AI_TRANSLATION_AZURE_API_KEY=…`,
   `AI_TRANSLATION_AZURE_REGION=<resource region>` (region header is only
   needed for regional endpoints; the global endpoint works without it).

### LibreTranslate on your own server (no per-character API at all)

On shared PHP hosting this cannot run locally (it needs Python +
CTranslate2 and ~4–8 GB RAM), but if you have your own server:

```bash
docker run -d --name libretranslate --restart unless-stopped \
  -p 5000:5000 \
  -e LT_LOAD_ONLY=fa,en,ar \
  -e LT_API_KEYS=true \
  -e LT_CHAR_LIMIT=100000 \
  -v lt-models:/home/libretranslate/.local/share/argos-translate \
  libretranslate/libretranslate
```

- Generate an API key in its admin UI; keep it behind your VPN/firewall —
  never expose an unauthenticated translator to the internet.
- `.env` on the shared host:
  `AI_TRANSLATION_DRIVER=libretranslate`,
  `AI_TRANSLATION_LIBRE_BASE_URL=https://your-server.example:5000`,
  `AI_TRANSLATION_LIBRE_API_KEY=…`.
- Quality is moderate (offline Argos models; fa→ar pivots via English).
  That is acceptable because drafts are always human-reviewed before
  publishing.

### OpenAI-compatible

`AI_TRANSLATION_DRIVER=openai` with `AI_TRANSLATION_API_KEY`,
`AI_TRANSLATION_BASE_URL`, `AI_TRANSLATION_MODEL` (unchanged).

## Flow

1. Admin → Translations → pick entity + target locale → *Create job*.
2. `TranslationService::createJob()` validates the entity, snapshots the fa
   source fields, and calls the provider synchronously (queue is `sync` on
   shared hosting).
3. Result stored in `translation_jobs.translated_payload` with status `draft`.
4. Admin reviews the payload (`<details>` preview) and **Apply**s it, or
   rejects/retries. Apply writes the locale row with
   `translation_status = machine_reviewed`.
5. Rows with `is_manual_locked = true` are never overwritten unless the actor
   has `translations:force_overwrite_manual` **and** checks force-overwrite.

## Errors

- Provider not configured / missing key → job `failed` with a clear message.
- HTTP/parse errors → job `failed` with the provider message (sanitised).
- Translation API keys live only in `.env` (server-side), never in the DB or logs.
