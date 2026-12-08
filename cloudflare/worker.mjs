import weapons from '../public/weapons.json' with { type: 'json' };
import relics from '../public/relics.json' with { type: 'json' };
import rifts from '../public/rifts.json' with { type: 'json' };
import bosses from '../public/bosses.json' with { type: 'json' };
import { renderSharePreview, sharePage } from '../share-preview.mjs';
import { renderComparisonPreview } from '../share-comparison-image.mjs';

const maxRequestBytes = 48 * 1024;
const statFields = { strength: '힘', agility: '민첩', adventure: '모험' };
const equipmentIds = new Map(Object.entries({ weapons, relics, rifts, bosses })
  .map(([catalog, data]) => [catalog, new Set(data.weapons.map(item => item.id))]));

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(request, body, status = 200, extraHeaders = {}) {
  return new Response(request.method === 'HEAD' ? null : JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

async function requestJson(request) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestError(415, 'JSON 형식의 요청이 필요합니다.');
  }
  if (Number(request.headers.get('Content-Length')) > maxRequestBytes) {
    throw new RequestError(413, '공략 요청의 용량이 너무 큽니다.');
  }

  const text = new TextDecoder();
  let body = '';
  let bytes = 0;
  if (request.body) {
    const reader = request.body.getReader();
    try {
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        bytes += part.value.byteLength;
        if (bytes > maxRequestBytes) {
          await reader.cancel();
          throw new RequestError(413, '공략 요청의 용량이 너무 큽니다.');
        }
        body += text.decode(part.value, { stream: true });
      }
    } finally {
      reader.releaseLock();
    }
    body += text.decode();
  }

  try {
    const payload = JSON.parse(body);
    if (payload && typeof payload === 'object' && !Array.isArray(payload)) return payload;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  throw new RequestError(400, '요청 형식을 확인해 주세요.');
}

function checkedText(value, label, max, required = true) {
  const cleaned = typeof value === 'string' ? value.trim() : '';
  if ((required && !cleaned) || cleaned.length > max) {
    throw new RequestError(400, `${label} 항목을 확인해 주세요. 최대 ${max}자까지 입력할 수 있습니다.`);
  }
  return cleaned;
}

function checkedStats(input) {
  if (input === undefined) return {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new RequestError(400, '공략 스탯 형식을 확인해 주세요.');
  }

  const stats = {};
  for (const [key, label] of Object.entries(statFields)) {
    const value = input[key];
    if (value === undefined || (typeof value === 'string' && !value.trim())) continue;
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new RequestError(400, `${label} 항목에는 0 이상의 정수가 필요합니다.`);
    }
    stats[key] = value;
  }
  return stats;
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

async function createGuide(request, db) {
  const fields = await requestJson(request);
  const guide = {
    id: crypto.randomUUID(),
    title: checkedText(fields.title, '제목', 100),
    author: checkedText(fields.author, '작성자', 40),
    classId: checkedText(fields.classId, '직업', 100, false),
    body: checkedText(fields.body, '본문', 6000),
    createdAt: new Date().toISOString(),
  };
  const stats = checkedStats(fields.stats);
  const equipment = checkedEquipment(fields.equipment, guide.classId);

  await db.prepare(`
    INSERT INTO beryndia_guides (
      id, title, author, class_id, body, strength, agility, adventure, created_at, equipment_catalog, equipment_id
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    guide.id, guide.title, guide.author, guide.classId, guide.body,
    stats.strength ?? null, stats.agility ?? null, stats.adventure ?? null, guide.createdAt,
    equipment?.catalog ?? null, equipment?.id ?? null,
  ).run();

  if (Object.keys(stats).length) guide.stats = stats;
  if (equipment) guide.equipment = equipment;
  return guide;
}

async function readGuides(db) {
  const { results } = await db.prepare(`
    SELECT id, title, author, class_id AS classId, body, strength, agility, adventure, created_at AS createdAt,
      equipment_catalog AS catalog, equipment_id AS equipmentId
    FROM beryndia_guides
    ORDER BY created_at DESC, id DESC
  `).all();

  return results.map(({ strength, agility, adventure, catalog, equipmentId, ...guide }) => {
    const stats = Object.fromEntries(Object.entries({ strength, agility, adventure })
      .filter(([, value]) => value !== null));
    if (Object.keys(stats).length) guide.stats = stats;
    if (catalog && equipmentId) guide.equipment = { catalog, id: equipmentId };
    return guide;
  });
}

async function readPublicGuide(db, id) {
  const guide = await db.prepare(`
    SELECT title, author, class_id AS classId,
      equipment_catalog AS catalog, equipment_id AS equipmentId
    FROM beryndia_guides
    WHERE id = ?
    LIMIT 1
  `).bind(id).first();

  if (!guide) return;
  const { catalog, equipmentId, ...metadata } = guide;
  if (catalog && equipmentId) metadata.equipment = { catalog, id: equipmentId };
  return metadata;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname !== '/api/guides') {
      if (pathname === '/api' || pathname.startsWith('/api/')) {
        return json(request, { error: '페이지를 찾을 수 없습니다.' }, 404);
      }
      const readRequest = request.method === 'GET' || request.method === 'HEAD';
      if (pathname === '/previews/compare') {
        if (!readRequest) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
        const image = await renderComparisonPreview(url.searchParams,
          path => env.ASSETS.fetch(new URL(path, url).href));
        return request.method === 'HEAD' ? new Response(null, { status: image.status, headers: image.headers }) : image;
      }
      if (!readRequest) return env.ASSETS.fetch(request);

      let preview;
      try {
        preview = await sharePage(url, id => readPublicGuide(env.DB, id));
      } catch (error) {
        console.error(error);
      }
      if (preview) {
        const index = await env.ASSETS.fetch(new URL('/', url).href, { method: request.method });
        if (!index.ok) return index;
        const body = request.method === 'HEAD' ? null : renderSharePreview(await index.text(), preview.metadata);
        return new Response(body, {
          status: preview.status,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
      return env.ASSETS.fetch(request);
    }

    try {
      if (request.method === 'POST') return json(request, { guide: await createGuide(request, env.DB) }, 201);
      if (request.method === 'GET' || request.method === 'HEAD') {
        return json(request, { guides: await readGuides(env.DB) });
      }
      return json(request, { error: '지원하지 않는 요청 방식입니다.' }, 405, { Allow: 'GET, HEAD, POST' });
    } catch (error) {
      if (error instanceof RequestError) return json(request, { error: error.message }, error.status);
      console.error(error);
      return json(request, { error: '서버에서 요청을 처리하지 못했습니다.' }, 500);
    }
  },
};
