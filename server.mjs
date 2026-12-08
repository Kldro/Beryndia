import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import weapons from './public/weapons.json' with { type: 'json' };
import relics from './public/relics.json' with { type: 'json' };
import rifts from './public/rifts.json' with { type: 'json' };
import bosses from './public/bosses.json' with { type: 'json' };
import { renderComparisonPreview } from './share-comparison-image.mjs';
import { renderSharePreview, sharePage } from './share-preview.mjs';

const projectDir = fileURLToPath(new URL('.', import.meta.url));
const publicDir = join(projectDir, 'public');
const dataDir = resolve(process.env.BERYNDIA_DATA_DIR || join(projectDir, '.beryndia-data'));
const guideDir = join(dataDir, 'guides');
const statsFile = join(dataDir, 'stats.json');
const emptyStats = { source: null, updatedAt: null, players: [], classes: [] };
const equipmentIds = new Map(Object.entries({ weapons, relics, rifts, bosses })
  .map(([catalog, data]) => [catalog, new Set(data.weapons.map(item => item.id))]));

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

class RequestError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

async function writeJson(path, value) {
  const temporaryPath = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
    await rename(temporaryPath, path);
  } finally {
    await rm(temporaryPath, { force: true });
  }
}

function checkedText(value, label, max, required = true) {
  const cleaned = typeof value === 'string' ? value.trim() : '';
  if ((required && !cleaned) || cleaned.length > max) {
    throw new RequestError(400, `${label} 항목을 확인해 주세요. 최대 ${max}자까지 입력할 수 있습니다.`);
  }
  return cleaned;
}

async function requestJson(request) {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestError(415, 'JSON 형식의 요청이 필요합니다.');
  }

  const parts = [];
  let size = 0;
  for await (const part of request.iterator({ destroyOnReturn: false })) {
    size += part.byteLength;
    if (size > 48 * 1024) {
      request.resume();
      throw new RequestError(413, '공략 요청의 용량이 너무 큽니다.');
    }
    parts.push(part);
  }

  try {
    const value = JSON.parse(Buffer.concat(parts).toString('utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  throw new RequestError(400, '요청 형식을 확인해 주세요.');
}

function sendJson(request, response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(request.method === 'HEAD' ? undefined : JSON.stringify(body));
}

async function listGuides() {
  let files;
  try {
    files = await readdir(guideDir);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const guides = await Promise.all(
    files.filter((file) => file.endsWith('.json')).map((file) => readJson(join(guideDir, file))),
  );
  return guides.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
}

async function readPublicGuide(id) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) return;
  try {
    const expected = join(await realpath(dataDir), 'guides', `${id}.json`);
    const file = await realpath(expected);
    if (file !== expected) return;
    const guide = await readJson(file);
    if (guide?.id === id) return guide;
  } catch (error) {
    if (!(error instanceof SyntaxError) && !['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) throw error;
  }
}

function checkedGuideStats(input) {
  if (input === undefined) return;
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new RequestError(400, '공략 스탯 형식을 확인해 주세요.');
  }

  const stats = {};
  for (const [key, label] of [['strength', '힘'], ['agility', '민첩'], ['adventure', '모험']]) {
    const value = input[key];
    if (value === undefined || (typeof value === 'string' && !value.trim())) continue;
    stats[key] = count(value, label);
  }
  if (Object.keys(stats).length) return stats;
}

function checkedEquipment(input, classId) {
  if (input == null) return;
  if (!equipmentIds.get(input.catalog)?.has(input.id)) {
    throw new RequestError(400, '도감에 등록된 장비를 선택해 주세요.');
  }
  if (input.catalog === 'weapons' && classId) {
    throw new RequestError(400, '신화 무기를 선택한 공략에는 직업을 지정할 수 없습니다.');
  }
  return { catalog: input.catalog, id: input.id };
}

async function createGuide(request) {
  const fields = await requestJson(request);
  const guide = {
    id: randomUUID(),
    title: checkedText(fields.title, '제목', 100),
    author: checkedText(fields.author, '작성자', 40),
    classId: checkedText(fields.classId, '직업', 100, false),
    body: checkedText(fields.body, '본문', 6000),
    createdAt: new Date().toISOString(),
  };
  const stats = checkedGuideStats(fields.stats);
  if (stats) guide.stats = stats;
  const equipment = checkedEquipment(fields.equipment, guide.classId);
  if (equipment) guide.equipment = equipment;
  await mkdir(guideDir, { recursive: true, mode: 0o700 });
  await writeJson(join(guideDir, `${guide.id}.json`), guide);
  return guide;
}

async function loadStats() {
  try {
    return await readJson(statsFile);
  } catch (error) {
    if (error.code === 'ENOENT') return emptyStats;
    throw error;
  }
}

function count(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RequestError(400, `${label} 항목에는 0 이상의 정수가 필요합니다.`);
  }
  return value;
}

function statRows(rows, key) {
  const keys = new Set();
  return rows.map((row) => {
    const label = checkedText(row?.[key], key, 100);
    if (keys.has(label.toLowerCase())) throw new RequestError(400, `통계 항목이 중복되었습니다. ${label}`);
    keys.add(label.toLowerCase());

    const record = { [key]: label, matches: count(row.matches, '경기 수'), wins: count(row.wins, '승리 수') };
    if (record.wins > record.matches) throw new RequestError(400, `승리 수가 경기 수를 초과합니다. ${label}`);
    if (key === 'name') {
      for (const field of ['kills', 'deaths', 'assists']) {
        if (row[field] !== undefined) record[field] = count(row[field], field);
      }
    }
    return record;
  });
}

async function importStats(inputPath) {
  const input = await readJson(resolve(inputPath));
  const updatedAt = Date.parse(input?.updatedAt);
  if (typeof input?.updatedAt !== 'string' || !Number.isFinite(updatedAt) ||
      !Array.isArray(input.players) || !Array.isArray(input.classes)) {
    throw new RequestError(400, '통계 파일에 updatedAt, players, classes 항목이 필요합니다.');
  }

  const stats = {
    source: checkedText(input.source, '출처', 200),
    updatedAt: new Date(updatedAt).toISOString(),
    players: statRows(input.players, 'name'),
    classes: statRows(input.classes, 'classId'),
  };
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  await writeJson(statsFile, stats);
  console.log(`전적을 가져왔습니다. 플레이어 ${stats.players.length}명, 직업 ${stats.classes.length}개`);
}

async function readPublicFile(relativePath) {
  if (relativePath.split('/').some((segment) => segment.startsWith('.'))) {
    throw new RequestError(404, '페이지를 찾을 수 없습니다.');
  }

  try {
    const root = await realpath(publicDir);
    const file = await realpath(join(root, relativePath));
    if (!file.startsWith(`${root}${sep}`)) throw new RequestError(404, '페이지를 찾을 수 없습니다.');

    return { file, content: await readFile(file) };
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) {
      throw new RequestError(404, '페이지를 찾을 수 없습니다.');
    }
    throw error;
  }
}

async function serveStatic(request, response, pathname, preview) {
  const isPage = Boolean(preview) || !extname(pathname);
  const { file, content } = await readPublicFile(isPage ? 'index.html' : pathname.slice(1));
  const body = preview?.metadata ? Buffer.from(renderSharePreview(content.toString('utf8'), preview.metadata)) : content;
  response.writeHead(preview?.status ?? 200, {
    'Content-Type': contentTypes[extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Length': body.byteLength,
    'Cache-Control': isPage ? 'no-cache' : 'public, max-age=300',
  });
  response.end(request.method === 'HEAD' ? undefined : body);
}

async function fetchComparisonAsset(path) {
  const decoded = decodeURIComponent(path);
  if (!/^\/assets\/previews\/[^/\\]+\.png$/.test(decoded)) return new Response(null, { status: 404 });
  try {
    const { content } = await readPublicFile(decoded.slice(1));
    return new Response(content, { headers: { 'Content-Type': 'image/png' } });
  } catch (error) {
    if (error instanceof RequestError && error.statusCode === 404) return new Response(null, { status: 404 });
    throw error;
  }
}

function allowMethods(request, response, methods) {
  if (methods.includes(request.method)) return;
  response.setHeader('Allow', methods.join(', '));
  throw new RequestError(405, '지원하지 않는 요청 방식입니다.');
}

async function route(request, response) {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  let url;
  let pathname;
  try {
    url = new URL(request.url, 'http://localhost');
    pathname = decodeURIComponent(url.pathname);
  } catch {
    throw new RequestError(400, '올바르지 않은 주소입니다.');
  }
  if (pathname === '/api/guides') {
    allowMethods(request, response, ['GET', 'HEAD', 'POST']);
    if (request.method === 'POST') {
      sendJson(request, response, 201, { guide: await createGuide(request) });
    } else {
      sendJson(request, response, 200, { guides: await listGuides() });
    }
    return;
  }
  if (pathname === '/api/stats') {
    allowMethods(request, response, ['GET', 'HEAD']);
    sendJson(request, response, 200, await loadStats());
    return;
  }
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    throw new RequestError(404, '페이지를 찾을 수 없습니다.');
  }
  allowMethods(request, response, ['GET', 'HEAD']);
  if (pathname === '/previews/compare') {
    const preview = await renderComparisonPreview(url.searchParams, fetchComparisonAsset);
    const body = Buffer.from(await preview.arrayBuffer());
    response.writeHead(preview.status, { ...Object.fromEntries(preview.headers), 'Content-Length': body.byteLength });
    response.end(request.method === 'HEAD' ? undefined : body);
    return;
  }
  await serveStatic(request, response, pathname, await sharePage(url, readPublicGuide));
}

if (dataDir === publicDir || dataDir.startsWith(`${publicDir}${sep}`)) {
  throw new Error('BERYNDIA_DATA_DIR 경로는 public 폴더 밖에 있어야 합니다.');
}

const [command, inputPath] = process.argv.slice(2);
if (command === 'import-stats' && inputPath) {
  try {
    await importStats(inputPath);
  } catch (error) {
    console.error(`전적을 가져오지 못했습니다. ${error.message}`);
    process.exitCode = 1;
  }
} else if (command) {
  console.error('사용법: node server.mjs [import-stats <통계 파일 경로>]');
  process.exitCode = 1;
} else {
  const host = process.env.HOST || '0.0.0.0';
  const port = Number(process.env.PORT || 3000);
  const server = createServer((request, response) => {
    route(request, response).catch((error) => {
      if (error instanceof RequestError) {
        sendJson(request, response, error.statusCode, { error: error.message });
      } else {
        console.error(error);
        sendJson(request, response, 500, { error: '서버에서 요청을 처리하지 못했습니다.' });
      }
    });
  });
  server.listen(port, host, () => console.log(`베르디아 사이트가 포트 ${server.address().port}에서 실행 중입니다.`));
}
