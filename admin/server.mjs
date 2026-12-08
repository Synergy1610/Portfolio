#!/usr/bin/env node
/**
 * Local control panel for the portfolio.
 *
 *   npm run admin   ->  http://127.0.0.1:4322
 *
 * Edits files in src/content and src/data directly. Nothing is exposed
 * beyond localhost. Publish runs git add/commit/push if a remote is set.
 */
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile, readdir, unlink, stat, mkdir, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOG_DIR = path.join(ROOT, 'src', 'content', 'log');
const PROJECT_DIR = path.join(ROOT, 'src', 'content', 'projects');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const PUBLIC_DIR = path.join(ROOT, 'public');
const RESUME_FILE = path.join(PUBLIC_DIR, 'resume.pdf');
const UI_DIR = path.join(ROOT, 'admin', 'public');
const PORT = Number(process.env.ADMIN_PORT || 4322);
const HOST = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

/* ------------------------------------------------------------------ */
/* frontmatter                                                         */
/* ------------------------------------------------------------------ */

function parseValue(raw) {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (raw === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  try {
    return JSON.parse(raw);
  } catch {
    return raw.replace(/^["']|["']$/g, '');
  }
}

function parseEntry(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const data = {};
  if (!match) return { data, body: text };

  for (const line of match[1].split(/\r?\n/)) {
    const index = line.indexOf(':');
    if (index < 1) continue;
    const key = line.slice(0, index).trim();
    const raw = line.slice(index + 1).trim();
    data[key] = parseValue(raw);
  }

  return { data, body: text.slice(match[0].length) };
}

function yamlValue(value) {
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  return JSON.stringify(String(value ?? ''));
}

function writeEntry(fields) {
  const lines = Object.entries(fields).map(([key, value]) => `${key}: ${yamlValue(value)}`);
  return `---\n${lines.join('\n')}\n---\n`;
}

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'entry';
}

function validId(id) {
  return typeof id === 'string' && /^[a-z0-9][a-z0-9-]*$/i.test(id);
}

async function uniqueId(dir, base) {
  let id = base;
  let n = 2;
  for (;;) {
    try {
      await stat(path.join(dir, `${id}.md`));
      id = `${base}-${n++}`;
    } catch {
      return id;
    }
  }
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(path.join(DATA_DIR, file), 'utf8'));
  } catch {
    return fallback;
  }
}

async function writeJson(file, value) {
  await writeFile(path.join(DATA_DIR, file), JSON.stringify(value, null, 2) + '\n');
}

async function readCollection(dir) {
  const files = (await readdir(dir)).filter((file) => file.endsWith('.md'));
  const items = [];
  for (const file of files) {
    const parsed = parseEntry(await readFile(path.join(dir, file), 'utf8'));
    items.push({ id: file.replace(/\.md$/, ''), ...parsed.data });
  }
  return items;
}

async function saveProjectAtOrder(id, fields) {
  const current = (await readCollection(PROJECT_DIR))
    .sort((a, b) => Number(a.order) - Number(b.order) || a.name.localeCompare(b.name))
    .filter((project) => project.id !== id);
  const position = Math.max(0, Math.min(current.length, Math.trunc(fields.order) - 1));
  current.splice(position, 0, { id, ...fields });

  for (let index = 0; index < current.length; index += 1) {
    const project = current[index];
    const file = path.join(PROJECT_DIR, `${project.id}.md`);
    let body = '';
    if (project.id !== id) {
      const parsed = parseEntry(await readFile(file, 'utf8'));
      body = parsed.body;
    }
    const updated = { ...project, order: index + 1 };
    delete updated.id;
    await writeFile(file, writeEntry(updated) + body);
  }

  return { id, ...fields, order: position + 1 };
}

function cleanLog(input, previous = {}) {
  const title = String(input.title ?? previous.title ?? '').trim();
  const summary = String(input.summary ?? previous.summary ?? '').trim();
  const date = String(input.date ?? previous.date ?? '').slice(0, 10);
  if (!title) throw new Error('title is required');
  if (!summary) throw new Error('summary is required');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('date must be YYYY-MM-DD');
  return {
    title,
    date,
    summary,
    draft: Boolean(input.draft ?? previous.draft ?? false),
  };
}

function cleanProject(input, previous = {}) {
  const name = String(input.name ?? previous.name ?? '').trim();
  const description = String(input.description ?? previous.description ?? '').trim();
  if (!name) throw new Error('name is required');
  if (!description) throw new Error('description is required');
  const status = String(input.status ?? previous.status ?? 'shipped');
  if (!['shipped', 'wip', 'hackathon', 'shelved'].includes(status)) {
    throw new Error('invalid status');
  }
  const url = String(input.url ?? previous.url ?? '').trim();
  const order = Number(input.order ?? previous.order ?? 99);
  if (!Number.isInteger(order) || order < 1) throw new Error('order must be a whole number from 1');
  const fields = {
    name,
    description,
    stack: String(input.stack ?? previous.stack ?? '').trim(),
    status,
    order,
    featured: Boolean(input.featured ?? previous.featured ?? true),
    draft: Boolean(input.draft ?? previous.draft ?? false),
  };
  if (url) fields.url = url;
  return fields;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2_000_000) {
        reject(new Error('request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function readRaw(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('file too large (max 12 MB)'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res, status, payload, type = 'application/json; charset=utf-8') {
  const body = typeof payload === 'string' || Buffer.isBuffer(payload) ? payload : JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(body);
}

/* ------------------------------------------------------------------ */
/* api                                                                 */
/* ------------------------------------------------------------------ */

async function getState() {
  const [log, projects, now, site, resumeFile] = await Promise.all([
    readCollection(LOG_DIR),
    readCollection(PROJECT_DIR),
    readJson('now.json', []),
    readJson('site.json', {}),
    readJson('resumeFile.json', null),
  ]);

  log.sort((a, b) => String(b.date).localeCompare(String(a.date)) || a.title.localeCompare(b.title));
  projects.sort((a, b) => Number(a.order) - Number(b.order) || a.name.localeCompare(b.name));
  projects.forEach((project) => {
    project.featured = project.featured !== false;
  });

  return { log, projects, now, site, resumeFile };
}

async function publish() {
  const steps = [];

  const run = async (label, args) => {
    try {
      const { stdout, stderr } = await exec('git', args, { cwd: ROOT, timeout: 120000 });
      steps.push({ label, ok: true, output: (stdout + stderr).trim() });
      return true;
    } catch (error) {
      const output = [error.stdout, error.stderr, error.message].filter(Boolean).join('\n').trim();
      steps.push({ label, ok: false, output });
      return false;
    }
  };

  const added = await run('git add -A', ['add', '-A']);
  const committed = added && await run('git commit -m "content: update from admin"', ['commit', '-m', 'content: update from admin']);
  const pushed = committed && await run('git push', ['push']);

  return {
    ok: Boolean(added && committed && pushed),
    steps,
    hint: pushed
      ? 'pushed. the github action will rebuild the site.'
      : 'nothing pushed. if this is a fresh checkout, set git user.name/email and add an origin remote first.',
  };
}

async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // api, resource, id?
  const resource = parts[1];
  const id = parts[2] ? decodeURIComponent(parts[2]) : null;

  if (req.method === 'GET' && resource === 'state') {
    return send(res, 200, await getState());
  }

  if (req.method === 'POST' && resource === 'publish') {
    return send(res, 200, await publish());
  }

  if (resource === 'log') {
    if (req.method === 'POST') {
      const body = await readBody(req);
      const fields = cleanLog(body);
      const entryId = await uniqueId(LOG_DIR, `${fields.date}-${slugify(fields.title)}`);
      await writeFile(path.join(LOG_DIR, `${entryId}.md`), writeEntry(fields));
      return send(res, 201, { id: entryId, ...fields });
    }
    if (id && validId(id) && req.method === 'PUT') {
      const file = path.join(LOG_DIR, `${id}.md`);
      const previous = parseEntry(await readFile(file, 'utf8')).data;
      const fields = cleanLog(await readBody(req), previous);
      await writeFile(file, writeEntry(fields));
      return send(res, 200, { id, ...fields });
    }
    if (id && validId(id) && req.method === 'DELETE') {
      await unlink(path.join(LOG_DIR, `${id}.md`));
      return send(res, 200, { id, deleted: true });
    }
  }

  if (resource === 'projects') {
    if (req.method === 'POST') {
      const body = await readBody(req);
      const fields = cleanProject(body);
      const entryId = await uniqueId(PROJECT_DIR, slugify(fields.name));
      const saved = await saveProjectAtOrder(entryId, fields);
      return send(res, 201, saved);
    }
    if (id && validId(id) && req.method === 'PUT') {
      const file = path.join(PROJECT_DIR, `${id}.md`);
      const previous = parseEntry(await readFile(file, 'utf8')).data;
      const fields = cleanProject(await readBody(req), previous);
      const saved = await saveProjectAtOrder(id, fields);
      return send(res, 200, saved);
    }
    if (id && validId(id) && req.method === 'DELETE') {
      await unlink(path.join(PROJECT_DIR, `${id}.md`));
      return send(res, 200, { id, deleted: true });
    }
  }

  if (resource === 'now' && req.method === 'PUT') {
    const body = await readBody(req);
    if (!Array.isArray(body)) throw new Error('now must be an array');
    const rows = body.map((row) => ({
      label: String(row.label ?? '').trim(),
      value: String(row.value ?? '').trim(),
    })).filter((row) => row.label || row.value);
    await writeJson('now.json', rows);
    return send(res, 200, rows);
  }

  if (resource === 'resume-file') {
    if (req.method === 'PUT') {
      const body = await readRaw(req);
      if (body.length < 5 || body.subarray(0, 5).toString('latin1') !== '%PDF-') {
        throw new Error('that file is not a pdf');
      }

      const header = req.headers['x-filename'];
      let name = 'resume.pdf';
      if (typeof header === 'string' && header) {
        try {
          name = decodeURIComponent(header);
        } catch {
          name = header;
        }
        name = path.basename(name).replace(/[^\w.\- ]+/g, '').trim().slice(0, 120) || 'resume.pdf';
        if (!/\.pdf$/i.test(name)) name += '.pdf';
      }

      await mkdir(PUBLIC_DIR, { recursive: true });
      await writeFile(RESUME_FILE, body);

      const meta = {
        name,
        size: body.length,
        uploaded: new Date().toISOString(),
        url: '/resume.pdf',
      };
      await writeJson('resumeFile.json', meta);
      return send(res, 200, meta);
    }

    if (req.method === 'DELETE') {
      await rm(RESUME_FILE, { force: true });
      await writeJson('resumeFile.json', null);
      return send(res, 200, { removed: true });
    }
  }

  if (resource === 'site' && req.method === 'PUT') {
    const body = await readBody(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('expected an object');
    if (body.resumeUpdated && !/^\d{2}-\d{2}-\d{4}$/.test(String(body.resumeUpdated))) {
      throw new Error('resume updated must be DD-MM-YYYY');
    }
    await writeJson('site.json', body);
    return send(res, 200, body);
  }

  throw Object.assign(new Error('not found'), { status: 404 });
}

/* ------------------------------------------------------------------ */
/* static                                                              */
/* ------------------------------------------------------------------ */

async function serveStatic(res, url) {
  const requested = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = path.resolve(UI_DIR, `.${requested}`);
  if (!file.startsWith(UI_DIR + path.sep)) return send(res, 403, { error: 'forbidden' });

  try {
    const body = await readFile(file);
    send(res, 200, body, MIME[path.extname(file)] ?? 'application/octet-stream');
  } catch {
    send(res, 404, { error: 'not found' });
  }
}

/* ------------------------------------------------------------------ */
/* server                                                              */
/* ------------------------------------------------------------------ */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host ?? HOST}`);

  try {
    if (url.pathname.startsWith('/api/')) {
      await api(req, res, url);
    } else {
      await serveStatic(res, url);
    }
  } catch (error) {
    const status = error.status ?? 400;
    send(res, status, { error: error.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`admin: http://${HOST}:${PORT}`);
  console.log(`editing: ${path.relative(process.cwd(), ROOT) || '.'}`);
  console.log('preview the site with: npm run dev');
});
