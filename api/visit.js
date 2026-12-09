/**
 * Vercel Serverless Function: /api/visit
 *
 * Receives lightweight passive & engagement beacons from the same origin
 * (bypassing third-party IP tracker blocks like Brave Shields / uBlock),
 * enriches with Vercel edge IP/geo headers, sanitizes fields, and forwards
 * asynchronously to Google Apps Script using VISITOR_SHEET_WEBHOOK_URL.
 */

const MAX_BODY_BYTES = 8192;
const WEBHOOK_TIMEOUT_MS = 4500;

function cleanCell(value, maxLen = 240) {
  if (value === null || value === undefined) return '';
  let str = String(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);

  // Neutralize spreadsheet formula injection characters (=, +, -, @)
  if (/^[=+\-@]/.test(str)) {
    str = "'" + str;
  }
  return str;
}

function safeDecode(value) {
  if (!value) return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return String(value);
  }
}

function parsePayload(req) {
  const raw = req.body;
  if (!raw) return null;
  if (typeof raw === 'object' && !Buffer.isBuffer(raw)) return raw;

  const text = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw);
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) return null;

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).end();
  }

  res.setHeader('Cache-Control', 'no-store');

  const data = parsePayload(req);
  if (!data || typeof data !== 'object') {
    return res.status(204).end();
  }

  const webhookUrl = process.env.VISITOR_SHEET_WEBHOOK_URL;
  if (!webhookUrl) {
    // Webhook not configured yet — fail silently so the site is never impacted.
    return res.status(204).end();
  }

  const forwardedFor = req.headers['x-forwarded-for'];
  const clientIp =
    (typeof forwardedFor === 'string' && forwardedFor.split(',')[0].trim()) ||
    req.headers['x-real-ip'] ||
    'Unknown';

  const country = cleanCell(req.headers['x-vercel-ip-country'] || 'Unknown', 32);
  const region = cleanCell(req.headers['x-vercel-ip-country-region'] || '', 64);
  const city = cleanCell(safeDecode(req.headers['x-vercel-ip-city'] || ''), 96);
  const locationParts = [city, region].filter(Boolean).join(', ') || 'Unknown';

  const eventType = data.event === 'engagement' ? 'engagement' : 'pageview';
  const interactions = Array.isArray(data.clicks)
    ? data.clicks.slice(0, 10).map((c) => cleanCell(c, 32)).filter(Boolean).join(' > ')
    : cleanCell(data.clicks || '', 180);

  const rowPayload = {
    timestamp: new Date().toISOString(),
    event: eventType,
    visitorId: cleanCell(data.visitorId || 'Anon', 40),
    visitCount: Number.isFinite(Number(data.visitCount)) ? Number(data.visitCount) : 1,
    sessionId: cleanCell(data.sessionId || '', 40),
    ip: cleanCell(clientIp, 64),
    country,
    location: locationParts,
    network: cleanCell(data.connection || 'Unknown', 64),
    url: cleanCell(data.url || '', 300),
    referrer: cleanCell(data.referrer || req.headers.referer || 'Direct', 300),
    deviceOs: cleanCell(data.deviceOs || '', 120),
    hardware: cleanCell(data.hardware || '', 64),
    screen: cleanCell(data.screen || '', 80),
    locale: cleanCell(data.locale || req.headers['x-vercel-ip-timezone'] || '', 120),
    userAgent: cleanCell(data.userAgent || req.headers['user-agent'] || '', 320),
    engagement: cleanCell(data.engagement || '', 120),
    interactions: cleanCell(
      [
        interactions,
        data.formInteracted ? 'form_engaged' : ''
      ]
        .filter(Boolean)
        .join(' | '),
      240
    )
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rowPayload),
      signal: controller.signal
    });
  } catch {
    // Ignore webhook errors/timeouts to keep response non-blocking and silent.
  } finally {
    clearTimeout(timer);
  }

  return res.status(204).end();
};
