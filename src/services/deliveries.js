import { config } from '../config/index.js';

export const inquiryPrefix = 'Portfolio inquiry: ';

// No message bodies or sender addresses leave Resend through this endpoint.
export async function recentDeliveries(env = process.env, request = fetch) {
  const key = env.RESEND_STATUS_API_KEY?.trim() || env.RESEND_API_KEY?.trim();
  if (!key) return { status: 'unconfigured' };
  try {
    const res = await request('https://api.resend.com/emails?limit=100', {
      headers: { Authorization: 'Bearer ' + key },
      redirect: 'error', signal: AbortSignal.timeout(4500)
    });
    if ([401,403].includes(res.status)) return { status: 'access' };
    if (!res.ok) return { status: 'unavailable' };
    const { data } = await res.json();
    if (!Array.isArray(data)) return { status: 'unavailable' };
    const recipient = config.smtp.receiverEmail.trim().toLowerCase();
    const items = data.filter(row =>
      row.subject?.startsWith(inquiryPrefix) &&
      row.to?.some(address => address.toLowerCase() === recipient)
    ).slice(0, 15).map(row => ({
      subject: row.subject.slice(inquiryPrefix.length, inquiryPrefix.length + 150),
      time: row.created_at,
      event: row.last_event || 'unknown'
    }));
    return { status: 'ready', items };
  } catch {
    return { status: 'unavailable' };
  }
}
