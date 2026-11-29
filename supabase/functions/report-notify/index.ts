// Mails new profile reports to the operator. Triggered by a data-free ping
// from the database (and by the keep-alive workflow as a fallback). It only
// ever mails reports it claims through a service-role-only RPC, so calling
// it without authentication cannot leak or invent anything.
//
// Secret required: GMAIL_APP_PASSWORD (Google app password of the sender).
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.9.16';

const SENDER = 'stammtischrechner@gmail.com';
const RECIPIENT = 'stammtischrechner@gmail.com';
const REASONS: Record<string, string> = {
  name: 'Unangemessener Name',
  photo: 'Unangemessenes Profilbild',
  harassment: 'Belästigung',
  other: 'Sonstiges',
};

type Report = {
  id: string;
  reason: string;
  details: string;
  display_name: string;
  has_photo: boolean;
  created_at: string;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// Projects on the new API keys get SUPABASE_SECRET_KEYS; older ones the
// legacy service-role JWT. Both are injected by the platform.
function serviceKey() {
  const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (secretKeys) {
    const keys = JSON.parse(secretKeys) as Record<string, string>;
    const first = keys.default ?? Object.values(keys)[0];
    if (first) return first;
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

function describe(report: Report) {
  const when = new Date(report.created_at).toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin',
  });
  return [
    `Gemeldet: ${report.display_name}${report.has_photo ? ' (mit Profilbild)' : ''}`,
    `Grund: ${REASONS[report.reason] ?? report.reason}`,
    `Beschreibung: ${report.details || '–'}`,
    `Zeitpunkt: ${when}`,
    `Meldungs-ID: ${report.id}`,
  ].join('\n');
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  const password = Deno.env.get('GMAIL_APP_PASSWORD');
  if (!password) return json({ error: 'GMAIL_APP_PASSWORD missing' }, 500);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), {
    auth: { persistSession: false },
  });
  const { data, error } = await admin.rpc('sk_claim_report_notifications');
  if (error) return json({ error: error.message }, 500);
  const reports = (data ?? []) as Report[];
  if (reports.length === 0) return json({ sent: 0 });

  try {
    const transport = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: SENDER, pass: password },
    });
    await transport.sendMail({
      from: `Stammtischrechner <${SENDER}>`,
      to: RECIPIENT,
      subject:
        reports.length === 1
          ? 'Neue Meldung im Stammtischrechner'
          : `${reports.length} neue Meldungen im Stammtischrechner`,
      text: [
        'Bitte innerhalb von 24 Stunden prüfen.',
        '',
        reports.map(describe).join('\n\n'),
        '',
        'Alle offenen Meldungen im Supabase-SQL-Editor:',
        "select * from private.sk_profile_reports where status = 'open' order by created_at;",
      ].join('\n'),
    });
  } catch (sendError) {
    await admin.rpc('sk_release_report_notifications', {
      p_ids: reports.map((report) => report.id),
    });
    return json({ error: `Mail failed: ${String(sendError)}` }, 502);
  }
  return json({ sent: reports.length });
});
