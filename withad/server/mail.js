// Optional email through Resend. Without a key nothing is sent and callers are told so.
export const mailReady = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
export async function mail(to, subject, text, replyTo) {
  if (!mailReady()) return false;
  try { const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject: subject.replace(/[\r\n]/g, ' ').slice(0, 180), text, ...(replyTo ? { reply_to: replyTo } : {}) }), signal: AbortSignal.timeout(10000) }); if (!r.ok) console.error('[mail]', r.status); return r.ok; } catch (e) { console.error('[mail]', e.message); return false; }
}
