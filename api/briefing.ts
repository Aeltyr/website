// Vercel Function: stores contact form submissions in Supabase Postgres.
// Set POSTGRES_URL (the Supabase Vercel integration does this) to the transaction pooler string, port 6543.
import postgres from "postgres";

const LIMITS = { name: 120, email: 200, org: 200, message: 4000 } as const;
type Field = keyof typeof LIMITS;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const json = (body: unknown, status = 200) => Response.json(body, { status });

// Returns null when the value is too long, so oversized input is rejected, not silently cut.
function field(body: Record<string, unknown>, key: Field): string | null {
  const raw = body[key];
  const v = typeof raw === "string" ? raw.trim() : "";
  return v.length > LIMITS[key] ? null : v;
}

export async function POST(request: Request): Promise<Response> {
  const url = process.env.POSTGRES_URL ?? process.env.DATABASE_URL;
  if (!url) return json({ error: "The form is not connected yet. Please try again later." }, 503);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  if (typeof body !== "object" || body === null) return json({ error: "Invalid request." }, 400);
  const b = body as Record<string, unknown>;

  // Honeypot: people never see this field, bots fill it. Pretend success so bots don't retry.
  if (typeof b.website === "string" && b.website !== "") return json({ ok: true });

  const name = field(b, "name");
  const email = field(b, "email");
  const org = field(b, "org");
  const message = field(b, "message");
  if (name === null || email === null || org === null || message === null) {
    return json({ error: "One of the fields is too long." }, 400);
  }
  if (!name || !EMAIL_RE.test(email)) {
    return json({ error: "Please enter your name and a valid email." }, 400);
  }

  // shortcut: no rate limit beyond the honeypot; add one (e.g. Upstash) if spam shows up.
  // prepare: false is required by Supabase's transaction pooler.
  const sql = postgres(url, { prepare: false, max: 1, connect_timeout: 10 });
  try {
    await sql`CREATE TABLE IF NOT EXISTS briefing_requests (
      id serial PRIMARY KEY,
      created_at timestamptz NOT NULL DEFAULT now(),
      name text NOT NULL,
      email text NOT NULL,
      org text,
      message text
    )`;
    // Supabase serves the public schema over its REST API. RLS with no policies keeps
    // submissions unreadable with the public anon key; this function's role owns the table.
    await sql`ALTER TABLE briefing_requests ENABLE ROW LEVEL SECURITY`;
    await sql`INSERT INTO briefing_requests (name, email, org, message)
      VALUES (${name}, ${email}, ${org || null}, ${message || null})`;
  } catch (err) {
    console.error("briefing insert failed", err);
    return json({ error: "Could not save your request. Please try again." }, 500);
  } finally {
    await sql.end({ timeout: 2 }).catch(() => {});
  }
  return json({ ok: true });
}
