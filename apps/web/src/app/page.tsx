/**
 * Phase 1 status page — deliberately NOT the Phase 6 public homepage.
 * It proves: SSR works, the shared package resolves, and the web app can
 * reach the API's health endpoint server-side. When the API is not
 * configured/reachable it says so plainly instead of faking success.
 */

// Rendered per-request so API_INTERNAL_URL is honoured at container runtime.
export const dynamic = "force-dynamic";

interface HealthBody {
  status?: string;
  service?: string;
}

async function fetchApiHealth(): Promise<
  | { state: "ok"; body: HealthBody }
  | { state: "unconfigured" }
  | { state: "unreachable"; detail: string }
> {
  const base = process.env.API_INTERNAL_URL;
  if (!base) return { state: "unconfigured" };
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/health/live`, {
      cache: "no-store",
    });
    if (!res.ok) return { state: "unreachable", detail: `HTTP ${res.status}` };
    return { state: "ok", body: (await res.json()) as HealthBody };
  } catch (err) {
    return {
      state: "unreachable",
      detail: err instanceof Error ? err.message : "network error",
    };
  }
}

export default async function HomePage() {
  const health = await fetchApiHealth();

  return (
    <main className="shell">
      <p className="eyebrow">Miandar Khedmat · میان‌دار خدمت</p>
      <h1>Platform skeleton — Phase 1</h1>
      <p className="lede">
        This is the Phase 1 infrastructure skeleton (web + API + database
        schema). The public homepage, campaigns and admin panel arrive in
        Phases 2–6. Nothing shown here is production content.
      </p>

      <section className="card" aria-label="API connectivity check">
        <h2>API connectivity</h2>
        {health.state === "ok" ? (
          <p>
            <span className="ok">● connected</span> —{" "}
            <code>
              {health.body.service ?? "api"}: {health.body.status ?? "ok"}
            </code>
          </p>
        ) : health.state === "unconfigured" ? (
          <p>
            <span className="warn">● not configured</span> — set{" "}
            <code>API_INTERNAL_URL</code> (e.g. <code>http://api:4000</code>{" "}
            inside Docker Compose) to enable the live check.
          </p>
        ) : (
          <p>
            <span className="warn">● unreachable</span> — {health.detail}
          </p>
        )}
      </section>

      <section className="card" aria-label="Phase roadmap">
        <h2>Roadmap</h2>
        <ol>
          <li>Phase 1 — infrastructure &amp; database (this skeleton)</li>
          <li>Phase 2 — authentication &amp; granular permissions</li>
          <li>Phase 3 — campaigns, categories &amp; series</li>
          <li>Phase 4 — financial management</li>
          <li>Phase 5 — CMS &amp; admin content management</li>
          <li>Phase 6 — public website &amp; multilingual UI</li>
        </ol>
      </section>
    </main>
  );
}
