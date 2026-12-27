'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const ROOT_DIR = path.resolve(__dirname);
const GRAPH_API_VERSION = process.env.FB_GRAPH_API_VERSION || 'v21.0';
const FB_OEMBED_ACCESS_TOKEN = (process.env.FB_OEMBED_ACCESS_TOKEN || '').trim();

const ALLOWED_FB_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'web.facebook.com',
  'mbasic.facebook.com',
  'fb.watch',
  'www.fb.watch',
  'fb.com',
  'www.fb.com',
]);

const STATIC_FILES = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/styles.css', 'styles.css'],
  ['/app.js', 'app.js'],
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function validateFacebookUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let parsed;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (!ALLOWED_FB_HOSTS.has(parsed.hostname.toLowerCase())) return null;
  parsed.protocol = 'https:';
  return parsed.toString();
}

async function handleOembed(reqUrl, res) {
  const rawTarget = reqUrl.searchParams.get('url') || '';
  const validTarget = validateFacebookUrl(rawTarget);

  if (!validTarget) {
    return sendJson(res, 400, {
      ok: false,
      error: 'El parámetro url debe ser un enlace válido de facebook.com o fb.watch.',
    });
  }

  if (!FB_OEMBED_ACCESS_TOKEN) {
    return sendJson(res, 503, {
      ok: false,
      error:
        'FB_OEMBED_ACCESS_TOKEN no está configurado. Define un token oficial de Meta con permiso oEmbed Read o usa el modo de inserción pública/manual.',
    });
  }

  const endpoint = new URL(`https://graph.facebook.com/${GRAPH_API_VERSION}/oembed_post`);
  endpoint.searchParams.set('url', validTarget);
  endpoint.searchParams.set('access_token', FB_OEMBED_ACCESS_TOKEN);
  endpoint.searchParams.set('omitscript', 'true');

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });

    const data = await response.json().catch(() => null);

    if (!response.ok || !data || data.error) {
      const apiMsg =
        data && data.error && typeof data.error.message === 'string'
          ? data.error.message
          : 'Meta Graph API no pudo obtener esta publicación.';
      return sendJson(res, 422, { ok: false, error: apiMsg });
    }

    return sendJson(res, 200, {
      ok: true,
      url: validTarget,
      author_name: typeof data.author_name === 'string' ? data.author_name : '',
      author_url: typeof data.author_url === 'string' ? data.author_url : '',
      provider_name: typeof data.provider_name === 'string' ? data.provider_name : 'Facebook',
    });
  } catch (err) {
    return sendJson(res, 502, {
      ok: false,
      error: err && err.name === 'TimeoutError'
        ? 'Tiempo de espera agotado al consultar la API oficial de Meta.'
        : 'No se pudo conectar con la API oficial de Meta.',
    });
  }
}

function serveStatic(pathname, res) {
  const filename = STATIC_FILES.get(pathname);
  if (!filename) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('No encontrado');
    return;
  }

  const filePath = path.resolve(ROOT_DIR, filename);
  if (!filePath.startsWith(ROOT_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Prohibido');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No encontrado');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);

  if (req.method === 'GET' && reqUrl.pathname === '/api/oembed') {
    handleOembed(reqUrl, res);
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    serveStatic(reqUrl.pathname, res);
    return;
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Método no permitido');
});

server.listen(PORT, HOST, () => {
  console.log(`FB a PDF activo en http://${HOST}:${PORT}`);
  if (!FB_OEMBED_ACCESS_TOKEN) {
    console.log(
      'Modo sin token oEmbed: la app usará inserción oficial pública de Facebook y modo manual.'
    );
  }
});
