# PERMISSIONS — granular authorisation model

The security core of the product. Rule zero: **the frontend hiding a button is never
authorisation.** Every API operation re-derives the caller's rights server-side and
injects them into the database query (scope-`where`), so an out-of-scope row is
unreachable even by direct API calls, ID guessing, or tampered filters.

## 1. Model

A user is granted zero or more **grants**. Each grant is one tuple:

```
(user_id, resource, action, scope_type, scope_id?)
scope_type ∈ { global, category, series, campaign }
scope_id   = null iff global; otherwise the id of that category/series/campaign
```

Plus one boolean: `users.is_super_admin` (break-glass; bypasses grant checks,
fully audited, intended for ≤2 named people; cannot be granted to oneself via API).

There are no fixed roles. The admin UI may offer *presets* (e.g. "Campaign manager",
"Finance viewer") but a preset is only a convenience that writes ordinary grant rows.

## 2. Resources & actions

Actions are independent verbs; a grant covers exactly one action.

| Resource | Actions | Scope applies? |
|---|---|---|
| `campaigns` | create, read, update, delete(→archive), publish | campaign/series/category/global |
| `campaign_categories` | create, read, update, delete, reorder | global only (categories are organisational) |
| `campaign_series` | create, read, update, delete | global for create; series scope for children |
| `donations` | create, read, update, export, read_sensitive | campaign-scoped read of finance |
| `expenses` | create, read, update, approve, export | campaign-scoped |
| `financial_documents` | create, read (download), delete | campaign-scoped |
| `financial_reports` | create, read, approve, publish, export | campaign-scoped |
| `news` / `pages` | create, read, update, delete, publish | global (content is organisational) |
| `public_reports` | create, read, update, approve, publish | campaign-scoped when linked to a campaign |
| `media` | create, read, delete | `read` follows the asset's parent scope for finance docs |
| `users` | create, read, update, delete(disable), manage_permissions | global, super-admin-managed |
| `translations` | update, force_overwrite_manual | follows parent resource scope; force = global+explicit |
| `settings` | read, update | global |
| `audit_logs` | read, export | scoped by `campaign_id` where present; global otherwise |
| `dashboard` | read | statistics inherit the user's *other* grants (no separate data) |

`read_sensitive` (donor phone full visibility, unmasked export columns) is
deliberately separate from `read`: list views mask phones (`0912•••45`) unless the
caller holds `donations:read_sensitive` in scope. Exports always require `export`
in scope *and* are audit-logged with filter fingerprint.

## 3. Resolution algorithm (deny by default)

For request `(user, resource, action, target?)`:

1. No session or `is_active=false` → unauthenticated.
2. `is_super_admin` → allow (audit `scope=bypass` on finance/permission ops).
3. Else, a grant matches iff `resource+action` equal **and** one of:
   - `scope_type=global`, or
   - target campaign's id ∈ granted campaign ids, or
   - target campaign's `series_id` ∈ granted series ids, or
   - target campaign's `category_id` ∈ granted category ids.
   (For category/series-targeted ops the analogous identity is used.)
4. Any match → allow; else deny. No partial credit, no role inheritance surprises.

**Query-level form:** list endpoints don't check-then-filter in memory. The
permission module returns a Prisma `where` fragment, e.g. for campaign-scoped reads:

```ts
// illustrative — exact builder implemented & tested in Phase 2
scopeWhereFor(user, 'donations:read') → {
  campaign: { OR: [
    { id:      { in: grantedCampaignIds } },
    { seriesId:{ in: grantedSeriesIds } },
    { categoryId:{ in: grantedCategoryIds } },
    // global ⇒ {} (no constraint)
  ]}
}
```

Aggregates, charts, dashboards and exports reuse the same fragment — a user can
never see totals that include out-of-scope rows (FR-D4). Single-record finance
reads return **404** (not 403) when the record exists but is out of scope, to avoid
an existence oracle; the audit log still records the denied attempt (SECURITY.md).

## 4. Worked examples (must all pass in the Phase-2 test suite)

| # | Setup | Attempt | Expected |
|---|---|---|---|
| E1 | Admin A: `campaigns:update` scoped to Campaign A only | update Campaign B by id | 404/403, B unchanged, audit entry |
| E2 | Admin A as above | list donations | only A's donations; B's rows absent from rows *and* totals |
| E3 | Admin F: `donations:read+export` global, no `read_sensitive` | export | phones masked; export logged |
| E4 | Admin F + `read_sensitive` in scope of A | download A's invoice doc | allowed, logged |
| E5 | Same user | download B's invoice doc (guessed id) | 404, no bytes, logged |
| E6 | User with `expenses:create` (maker) but not `approve` | self-approve own expense | 403 |
| E7 | User with `public_reports:create` scoped A | publish report for A (lacks `publish`) | 403; report stays draft |
| E8 | Non-super-admin with `users:create` but no `manage_permissions` | grant self global finance rights | 403 |
| E9 | Super admin | any of the above | allowed, `bypass` audit marker present |
| E10 | Category-scoped admin (Category X) | create campaign *in* X / *outside* X | allowed / denied respectively |

## 5. Lifecycle rules

- Grants are created/revoked only by a user holding `users:manage_permissions`
  (super-admin in practice); every change is audit-logged with before/after.
- Granting `global` finance scopes requires the same permission + step-up
  confirmation in UI (defence in depth; server rule is the permission itself).
- Disabling a user revokes sessions immediately (checked per-request against `is_active`).
- Last-super-admin protection: the API refuses to demote/disable the sole remaining
  active super-admin.
- Scope target must exist at grant time; deleting a category with grants is
  `RESTRICT`ed — grants to a disabled category simply match nothing.

## 6. Permission-administration UX (Phase 2 UI, Persian)

User editor lists resources × actions checkboxes with a scope picker
(whole organisation / pick categories / pick series / pick campaigns, multi-select).
The UI renders only what the *actor* may grant; the API re-validates the entire
submitted grant set (a tampered request cannot grant what the actor lacks).

## 7. Testing obligation

PERMISSIONS is not done when the table exists — it is done when E1–E10 (plus
IDOR/fuzz variants, TESTING.md) pass against a real database in CI. Phases 7–8
re-run the suite unchanged under new endpoints.
