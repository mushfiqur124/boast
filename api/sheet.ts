// GET /api/sheet?url=<Google Sheets link>
// Fetches a Google Sheet (e.g. a Google Form's responses sheet) as CSV for Dawg of the Year.
// Only docs.google.com spreadsheet links are accepted, so this can't be used to fetch anything else.
// The sheet must be shared as "Anyone with the link can view" (or published to the web).
import { json } from './_lib/data.js';

export const config = { maxDuration: 30 };

const MAX_BYTES = 2_000_000;

/** Turn any Google Sheets link into its CSV export URL, or null if it isn't one. */
export function csvUrlFor(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.hostname !== 'docs.google.com') return null;
  const gid = u.searchParams.get('gid') ?? /[#&]gid=(\d+)/.exec(u.hash)?.[1] ?? null;
  const gidPart = gid && /^\d+$/.test(gid) ? `&gid=${gid}` : '';
  // Published to the web: /spreadsheets/d/e/<pubId>/pubhtml
  const pub = /^\/spreadsheets\/d\/e\/([A-Za-z0-9_-]{20,})\//.exec(u.pathname);
  if (pub) return `https://docs.google.com/spreadsheets/d/e/${pub[1]}/pub?output=csv${gidPart}`;
  const id = /^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(u.pathname);
  if (id) return `https://docs.google.com/spreadsheets/d/${id[1]}/export?format=csv${gidPart}`;
  return null;
}

export async function handleSheet(request: Request): Promise<Response> {
  if (request.method !== 'GET') return json({ error: 'Method not allowed — use GET' }, 405);
  const raw = new URL(request.url).searchParams.get('url') ?? '';
  const target = csvUrlFor(raw);
  if (!target) return json({ error: 'That is not a Google Sheets link. Open the responses sheet and copy the link from the address bar.' }, 400);
  try {
    const res = await fetch(target, { redirect: 'follow', headers: { accept: 'text/csv' } });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || type.includes('text/html')) {
      return json({ error: 'Google would not share that sheet. In the sheet, click Share and set General access to "Anyone with the link".' }, 403);
    }
    const text = await res.text();
    if (text.length > MAX_BYTES) return json({ error: 'That sheet is too big.' }, 413);
    return new Response(text, { status: 200, headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store' } });
  } catch (error) {
    console.error('sheet fetch failed', error instanceof Error ? error.message : error);
    return json({ error: 'Could not reach Google Sheets. Try again.' }, 502);
  }
}

export default {
  fetch: handleSheet,
};
