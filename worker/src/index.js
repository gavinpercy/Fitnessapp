/**
 * Durability Block ⇄ Strava sync server (Cloudflare Worker).
 *
 * Why it exists: Strava's token exchange needs a client secret, which must never ship in a web
 * app. This worker holds the secret and the athlete's tokens (in KV), and hands the app only
 * trimmed activity data.
 *
 * Pairing: the app makes a random "pair key" and opens /connect?key=…; after the athlete approves
 * on Strava, /callback stores the tokens under that key. The app then calls the API with the key
 * in the X-Pair-Key header. This works no matter which browser the Strava login opens in, which
 * matters for home-screen apps on iPhone.
 *
 * Env: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET (secrets), APP_URL (var), TOKENS (KV binding).
 */

const STRAVA = 'https://www.strava.com';
const KEY_RE = /^[A-Za-z0-9_-]{32,64}$/;

class HttpError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      switch (url.pathname) {
        case '/':
          return json({ ok: true, service: 'durability-strava', configured: !!(clientId(env) && clientSecret(env)), clientIdLooksValid: /^\d+$/.test(clientId(env)), secretLooksValid: /^[0-9a-f]{40}$/.test(clientSecret(env)) }, cors);
        case '/connect':
          return connect(url, env);
        case '/callback':
          return await callback(url, env);
        case '/status':
          return json(await status(req, env), cors);
        case '/activities':
          return json(await activities(req, url, env), cors);
        case '/laps':
          return json(await laps(req, url, env), cors);
        case '/streams':
          return json(await streams(req, url, env), cors);
        case '/backup':
          if (req.method === 'POST') return json(await saveBackup(req, env), cors);
          return json(await getBackup(req, url, env), cors);
        case '/backups':
          return json(await listBackups(req, env), cors);
        case '/disconnect':
          if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
          return json(await disconnect(req, env), cors);
        default:
          throw new HttpError(404, 'not_found');
      }
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      return json({ error: e.code || 'server_error', message: e.message }, cors, status);
    }
  },
};

// ------------------------------------------------------------------ helpers

function corsHeaders(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = new Set();
  if (env.APP_URL) allowed.add(new URL(env.APP_URL).origin);
  for (const o of (env.EXTRA_ORIGINS || '').split(',')) if (o.trim()) allowed.add(o.trim());
  const ok = allowed.has(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : 'null',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Pair-Key',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(body, headers = {}, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function page(env, title, body, ok) {
  const app = env.APP_URL ? esc(env.APP_URL) : '';
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0e1217;color:#e8ecf1;font:16px/1.5 system-ui,-apple-system,sans-serif;padding:24px;box-sizing:border-box}
main{max-width:380px;text-align:center}.ic{width:72px;height:72px;border-radius:50%;display:grid;place-items:center;margin:0 auto 18px;font-size:36px;font-weight:700;background:${ok ? '#4cc38a' : '#e5534b'};color:#0e1217}
h1{font-size:24px;margin:0 0 8px}p{color:#a3adba;margin:0 0 22px}
a{display:inline-block;padding:14px 22px;border-radius:14px;background:#ee7044;color:#1a0f0a;font-weight:700;text-decoration:none}
</style></head><body><main><div class="ic">${ok ? '✓' : '!'}</div><h1>${esc(title)}</h1><p>${body}</p>
${app ? `<a href="${app}">Back to Durability</a>` : ''}</main></body></html>`,
    { status: ok ? 200 : 400, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
  );
}

function pairKey(req) {
  const key = req.headers.get('X-Pair-Key') || '';
  if (!KEY_RE.test(key)) throw new HttpError(400, 'bad_key');
  return key;
}

const clientId = (env) => String(env.STRAVA_CLIENT_ID || '').trim();
const clientSecret = (env) => String(env.STRAVA_CLIENT_SECRET || '').trim();

async function stravaToken(env, params) {
  const res = await fetch(`${STRAVA}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId(env), client_secret: clientSecret(env), ...params }),
  });
  if (!res.ok) {
    // Strava says which field it rejected, e.g. [{ resource: 'Application', field: 'client_secret', code: 'invalid' }]
    const body = await res.json().catch(() => ({}));
    const fields = (body.errors || []).map((e) => `${e.field || e.resource}`).join(',');
    const code = /client_secret|client_id|Application/.test(fields) ? 'bad_client' : /code/.test(fields) ? 'bad_code' : 'strava_token_failed';
    throw new HttpError(res.status === 400 || res.status === 401 ? 401 : 502, code, `Strava token request failed (${res.status}${fields ? `: ${fields}` : ''})`);
  }
  return res.json();
}

/** Returns a valid access token for the pair key, refreshing it if it's about to expire. */
async function accessToken(env, key) {
  const rec = await env.TOKENS.get(key, 'json');
  if (!rec) throw new HttpError(401, 'not_connected');
  if (rec.expires_at - 120 > Date.now() / 1000) return rec;
  let t;
  try {
    t = await stravaToken(env, { grant_type: 'refresh_token', refresh_token: rec.refresh_token });
  } catch (e) {
    if (e.status === 401) await env.TOKENS.delete(key); // access was revoked on Strava
    throw e;
  }
  const next = { ...rec, access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at };
  await env.TOKENS.put(key, JSON.stringify(next));
  return next;
}

async function stravaGet(env, key, path) {
  const rec = await accessToken(env, key);
  const res = await fetch(`${STRAVA}/api/v3${path}`, { headers: { Authorization: `Bearer ${rec.access_token}` } });
  if (res.status === 401) {
    await env.TOKENS.delete(key);
    throw new HttpError(401, 'not_connected', 'Strava access was revoked');
  }
  if (res.status === 404) throw new HttpError(404, 'not_found', 'Not found on Strava');
  if (res.status === 429) throw new HttpError(429, 'rate_limited', 'Strava rate limit reached — try again in 15 minutes');
  if (!res.ok) throw new HttpError(502, 'strava_error', `Strava responded ${res.status}`);
  return res.json();
}

// ------------------------------------------------------------------ routes

function connect(url, env) {
  const key = url.searchParams.get('key') || '';
  if (!KEY_RE.test(key)) return page(env, 'Link expired', 'Open Durability and tap <b>Connect with Strava</b> again.', false);
  if (!clientId(env)) return page(env, 'Not set up yet', 'The Strava client ID is missing on the sync server.', false);
  const auth = new URL(`${STRAVA}/oauth/authorize`);
  auth.search = new URLSearchParams({
    client_id: clientId(env),
    redirect_uri: `${url.origin}/callback`,
    response_type: 'code',
    approval_prompt: 'auto',
    scope: 'read,activity:read_all',
    state: key,
  }).toString();
  return Response.redirect(auth.toString(), 302);
}

async function callback(url, env) {
  const key = url.searchParams.get('state') || '';
  const code = url.searchParams.get('code');
  const scope = url.searchParams.get('scope') || '';
  if (url.searchParams.get('error') || !code) return page(env, 'Not connected', 'Strava access wasn’t granted. Go back to the app and try again.', false);
  if (!KEY_RE.test(key)) return page(env, 'Link expired', 'Open Durability and tap <b>Connect with Strava</b> again.', false);
  if (!/activity:read/.test(scope))
    return page(env, 'One more tick needed', 'Durability needs permission to <b>view your activities</b>. Go back and connect again, leaving that box ticked.', false);
  let t;
  try {
    t = await stravaToken(env, { code, grant_type: 'authorization_code' });
  } catch (e) {
    if (e.code === 'bad_code')
      return page(env, 'Link already used', 'That Strava approval was already used or expired. Go back to Durability and tap <b>Connect with Strava</b> again.', false);
    if (e.code === 'bad_client' || e.status === 401)
      return page(
        env,
        'Strava rejected the app keys',
        `The <b>Client Secret</b> saved in GitHub doesn’t match your Strava app. On strava.com/settings/api, tap <i>show</i> next to <b>Client Secret</b> (not the Access or Refresh Token), copy it into the GitHub secret STRAVA_CLIENT_SECRET, and re-run the deploy.<br><br><small>${esc(e.message)}</small>`,
        false,
      );
    return page(env, 'Strava is having trouble', `Try again in a minute.<br><br><small>${esc(e.message)}</small>`, false);
  }
  const rec = {
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: t.expires_at,
    athlete: { id: t.athlete?.id, firstname: t.athlete?.firstname || '' },
    connected_at: new Date().toISOString(),
  };
  await env.TOKENS.put(key, JSON.stringify(rec));
  const who = rec.athlete.firstname ? `, ${esc(rec.athlete.firstname)}` : '';
  return page(env, `Connected${who}`, 'Strava is linked. Head back to Durability — your runs will sync automatically from now on.', true);
}

async function status(req, env) {
  const rec = await env.TOKENS.get(pairKey(req), 'json');
  return rec ? { connected: true, athlete: { firstname: rec.athlete?.firstname || '' } } : { connected: false };
}

const SPORTS = new Set(['Run', 'TrailRun', 'VirtualRun', 'Ride', 'VirtualRide', 'EBikeRide', 'Walk', 'Hike', 'WeightTraining', 'Workout', 'Crossfit', 'Yoga']);

async function activities(req, url, env) {
  const key = pairKey(req);
  const after = Math.max(0, parseInt(url.searchParams.get('after') || '0', 10) || 0);
  const out = [];
  for (let page = 1; page <= 5; page++) {
    const list = await stravaGet(env, key, `/athlete/activities?after=${after}&per_page=100&page=${page}`);
    for (const a of list) {
      const sport = a.sport_type || a.type;
      if (!SPORTS.has(sport)) continue;
      out.push({
        id: a.id,
        name: a.name,
        sport,
        start: a.start_date_local, // local wall-clock time, formatted with a trailing Z
        distance: a.distance,
        moving: a.moving_time,
        elapsed: a.elapsed_time,
        hr: a.has_heartrate ? a.average_heartrate : undefined,
        maxHr: a.has_heartrate ? a.max_heartrate : undefined,
        cadence: a.average_cadence,
        elev: a.total_elevation_gain,
      });
    }
    if (list.length < 100) break;
  }
  return { activities: out };
}

async function laps(req, url, env) {
  const id = url.searchParams.get('id') || '';
  if (!/^\d+$/.test(id)) throw new HttpError(400, 'bad_id');
  const list = await stravaGet(env, pairKey(req), `/activities/${id}/laps`);
  return { laps: list.map((l) => ({ distance: l.distance, moving: l.moving_time, hr: l.average_heartrate })) };
}

/**
 * Second-by-second data for one activity, thinned to at most ~900 points so the phone can work out
 * time in heart-rate zones and how pace, heart rate and cadence held up from the first half to the second.
 */
async function streams(req, url, env) {
  const id = url.searchParams.get('id') || '';
  if (!/^\d+$/.test(id)) throw new HttpError(400, 'bad_id');
  let s;
  try {
    s = await stravaGet(env, pairKey(req), `/activities/${id}/streams?keys=time,heartrate,cadence,velocity_smooth,moving&key_by_type=true`);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return { streams: null };
    throw e;
  }
  const time = s?.time?.data;
  if (!Array.isArray(time) || !time.length) return { streams: null };
  const step = Math.max(1, Math.ceil(time.length / 900));
  const pick = (arr, f = (x) => x) => (Array.isArray(arr) ? arr.filter((_, i) => i % step === 0).map(f) : undefined);
  return {
    streams: {
      t: pick(time),
      hr: pick(s.heartrate?.data),
      cad: pick(s.cadence?.data),
      v: pick(s.velocity_smooth?.data, (x) => Math.round(x * 100) / 100),
      m: pick(s.moving?.data, (x) => (x ? 1 : 0)),
    },
  };
}

// ------------------------------------------------------------------ backups
//
// The app's data, saved under the Strava athlete (not the phone), so connecting Strava on a new
// phone brings everything back. "latest" plus one snapshot per day, kept for 35 days.

const MAX_BACKUP = 5 * 1024 * 1024;

async function athleteOf(req, env) {
  const rec = await env.TOKENS.get(pairKey(req), 'json');
  if (!rec) throw new HttpError(401, 'not_connected', 'Connect Strava to use cloud backup');
  if (!rec.athlete?.id) throw new HttpError(409, 'reconnect', 'Connect Strava again to turn on cloud backup');
  return rec.athlete.id;
}

async function saveBackup(req, env) {
  const id = await athleteOf(req, env);
  const body = await req.text();
  if (body.length > MAX_BACKUP) throw new HttpError(413, 'too_large', 'Backup is too large');
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw new HttpError(400, 'bad_json');
  }
  if (!parsed || parsed.app !== 'durability-block' || !parsed.program) throw new HttpError(400, 'bad_backup');
  const savedAt = new Date().toISOString();
  const meta = { savedAt, sessions: Object.values(parsed.logs || {}).filter((l) => l && l.done).length, bytes: body.length };
  await env.TOKENS.put(`backup:${id}:latest`, body, { metadata: meta });
  await env.TOKENS.put(`backup:${id}:${savedAt.slice(0, 10)}`, body, { metadata: meta, expirationTtl: 35 * 86400 });
  return { saved: true, ...meta };
}

async function listBackups(req, env) {
  const id = await athleteOf(req, env);
  const res = await env.TOKENS.list({ prefix: `backup:${id}:` });
  const items = res.keys
    .map((k) => ({ id: k.name.split(':').pop(), ...(k.metadata || {}) }))
    .sort((a, b) => (a.id === 'latest' ? -1 : b.id === 'latest' ? 1 : b.id.localeCompare(a.id)));
  return { backups: items };
}

async function getBackup(req, url, env) {
  const id = await athleteOf(req, env);
  const which = url.searchParams.get('id') || 'latest';
  if (which !== 'latest' && !/^\d{4}-\d{2}-\d{2}$/.test(which)) throw new HttpError(400, 'bad_id');
  const body = await env.TOKENS.get(`backup:${id}:${which}`);
  if (!body) return { backup: null };
  return { backup: JSON.parse(body) };
}

async function disconnect(req, env) {
  const key = pairKey(req);
  const rec = await env.TOKENS.get(key, 'json');
  if (rec) {
    try {
      const t = await accessToken(env, key);
      await fetch(`${STRAVA}/oauth/deauthorize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ access_token: t.access_token }),
      });
    } catch {
      /* already revoked — still forget it here */
    }
    await env.TOKENS.delete(key);
  }
  return { connected: false };
}
