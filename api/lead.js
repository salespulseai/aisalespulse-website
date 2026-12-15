// Early-access lead handler.
// Emails the team via Resend when RESEND_API_KEY is set (Vercel env var).
//
// Rule: never drop a lead.
// - A lead is refused (400) only when it has neither a name nor a contact.
// - The hidden "website" field is a bot trap. A filled one still sends, with
//   "[possible bot]" in the subject, because autofill can fill it for a real person.
// - If the email cannot go out (no key, Resend error, crash) the lead is written
//   to the function log as a last-resort copy, and the non-2xx answer makes the
//   page open a pre-filled mailto and tell the visitor to press Send.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }
  let lead = null;
  const logUnsent = (why) => {
    console.error(`LEAD NOT EMAILED (${why}): ` +
      (lead ? JSON.stringify(lead) : String(typeof req.body === 'string' ? req.body : JSON.stringify(req.body)).slice(0, 1000)));
  };
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    // Every field on one line: no line breaks can reach the subject or headers.
    const oneLine = (v, max = 300) => (v == null ? '' : v).toString().replace(/[\r\n]+/g, ' ').trim().slice(0, max);

    lead = {
      name: oneLine(body.name, 200),
      contact: oneLine(body.contact, 200),
      reps: oneLine(body.reps, 50),
      lang: oneLine(body.lang, 8),
      cameFrom: oneLine(body.cameFrom),   // how the visitor arrived (set by /first-touch.js)
      firstPage: oneLine(body.firstPage),
      trap: oneLine(body.website, 200),   // the hidden bot-trap field
    };
    const { name, contact, reps, lang, cameFrom, firstPage, trap } = lead;

    if (!name && !contact) {
      res.status(400).json({ error: 'missing_fields' });
      return;
    }

    // Reply-to only gets a clean address. The field says "Email or WhatsApp number",
    // so it can hold "ana@shop.com / +1 305..." and a malformed reply-to could make
    // Resend refuse the whole email. The full text is always in the body.
    const found = contact.match(/[^\s@<>,;:()"'\[\]]+@[^\s@<>,;:()"'\[\]]+\.[A-Za-z]{2,}/);
    const replyTo = found ? found[0] : undefined;

    const key = process.env.RESEND_API_KEY;
    if (!key) {
      logUnsent('501 no RESEND_API_KEY');
      res.status(501).json({ error: 'email_not_configured' });
      return;
    }

    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Pulse Website <noreply@aisalespulse.com>',
        // Both inboxes until Eran says to drop the old one (2026-12-14).
        to: ['eran@aisalespulse.com', 'eran@tradingunlimited.com'],
        reply_to: replyTo,
        subject: `${trap ? '[possible bot] ' : ''}New early-access request — ${name || '(no name given)'}`,
        text: `Name: ${name || '(no name given)'}\nEmail / WhatsApp: ${contact || '(no contact given)'}\nSales reps: ${reps || '-'}\nLanguage: ${lang || '-'}\nCame from: ${cameFrom || 'direct or unknown'}\nFirst page on site: ${firstPage || '-'}` +
          (trap ? `\n\nPossible bot: the hidden "website" field was filled in with: ${trap}` : ''),
      }),
    });

    if (!r.ok) {
      const detail = await r.text().catch(() => '');
      logUnsent(`502 Resend ${r.status} ${detail.slice(0, 200)}`);
      res.status(502).json({ error: 'email_send_failed', detail: detail.slice(0, 300) });
      return;
    }

    res.status(200).json({ ok: true });
  } catch (e) {
    logUnsent(`500 ${String(e).slice(0, 200)}`);
    res.status(500).json({ error: 'server_error', detail: String(e).slice(0, 200) });
  }
}
