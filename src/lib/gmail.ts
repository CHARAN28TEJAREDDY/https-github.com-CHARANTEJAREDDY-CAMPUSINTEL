export function buildGmailWebComposeUrl(params: {
  to: string;
  subject: string;
  body: string;
}): string {
  const url = new URL('https://mail.google.com/mail/');
  url.searchParams.set('view', 'cm');
  url.searchParams.set('fs', '1');
  if (params.to) url.searchParams.set('to', params.to);
  if (params.subject) url.searchParams.set('su', params.subject);
  if (params.body) url.searchParams.set('body', params.body);
  return url.toString();
}

export function buildMailtoUrl(params: {
  to: string;
  subject: string;
  body: string;
}): string {
  const qs = new URLSearchParams();
  if (params.subject) qs.set('subject', params.subject);
  if (params.body) qs.set('body', params.body);
  return `mailto:${encodeURIComponent(params.to || '')}?${qs.toString()}`;
}

export function buildWhatsAppUrl(phoneRaw: string, text: string): string {
  const digits = phoneRaw.replace(/[^\d]/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  if (normalized.length >= 10) {
    return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
  }
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}

function encodeBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function buildRfc2822Email(params: {
  to: string;
  subject: string;
  body: string;
  fromEmail?: string;
}): string {
  const headers = [
    params.fromEmail ? `From: ${params.fromEmail}` : '',
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
  ]
    .filter(Boolean)
    .join('\r\n');

  return `${headers}\r\n\r\n${params.body}`;
}

export async function sendEmailViaGmailApi(params: {
  accessToken: string;
  to: string;
  subject: string;
  body: string;
  fromEmail?: string;
}): Promise<{ id: string; threadId?: string }> {
  const raw = encodeBase64Url(buildRfc2822Email(params));
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg = errBody?.error?.message || `Gmail API HTTP ${res.status}`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return (await res.json()) as { id: string; threadId?: string };
}

export async function createDraftViaGmailApi(params: {
  accessToken: string;
  to: string;
  subject: string;
  body: string;
  fromEmail?: string;
}): Promise<{ id: string }> {
  const raw = encodeBase64Url(buildRfc2822Email(params));
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message: { raw } }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const msg = errBody?.error?.message || `Gmail Draft HTTP ${res.status}`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return (await res.json()) as { id: string };
}

export interface GmailReplySnippet {
  id: string;
  from: string;
  subject: string;
  snippet: string;
  date: string;
}

export async function fetchGmailInboxReplies(
  accessToken: string,
  query = 'in:inbox',
): Promise<GmailReplySnippet[]> {
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=6&q=${encodeURIComponent(query)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (!listRes.ok) {
    const errBody = await listRes.json().catch(() => ({}));
    const msg = errBody?.error?.message || `Gmail API HTTP ${listRes.status}`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = listRes.status;
    throw err;
  }

  const listJson = (await listRes.json()) as { messages?: Array<{ id: string }> };
  const ids = (listJson.messages || []).slice(0, 5);
  const results: GmailReplySnippet[] = [];

  for (const item of ids) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!msgRes.ok) continue;
    const msg = (await msgRes.json()) as {
      id: string;
      snippet?: string;
      payload?: { headers?: Array<{ name: string; value: string }> };
    };
    const headers = msg.payload?.headers || [];
    const getHeader = (n: string) => headers.find((h) => h.name.toLowerCase() === n.toLowerCase())?.value || '';
    results.push({
      id: msg.id,
      from: getHeader('From') || 'Unknown Sender',
      subject: getHeader('Subject') || '(No subject)',
      snippet: msg.snippet || '',
      date: getHeader('Date') || '',
    });
  }

  return results;
}
