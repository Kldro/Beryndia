import gameData from './public/game-data.json' with { type: 'json' };
import patchNotes from './public/patch-notes.json' with { type: 'json' };

const origin = 'https://beryndia.tierroom-bb8916c91d92.workers.dev';
const siteName = '미니베르디아';
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => entities[character]);
}

function patchHighlight(section) {
  const isValueChange = detail => detail && typeof detail === 'object';
  const change = section.changes.find(entry => entry.items.some(isValueChange)) || section.changes[0];
  if (!change) return '';
  const values = change.items.filter(isValueChange);
  const details = (values.length ? values : change.items).slice(0, 2).map(detail => typeof detail === 'string'
    ? detail
    : `${detail.label} ${detail.from} → ${detail.to}`);
  return `${section.title} ${section.changes.length}건 중 ${change.name} ${details.join(', ')}`.trim();
}

function patchMetadata(patch) {
  const changes = patch.sections.flatMap(section => section.changes);
  const buffs = changes.filter(change => change.kind === 'buff').length;
  const nerfs = changes.filter(change => change.kind === 'nerf').length;
  const counts = [['상향', buffs], ['하향', nerfs], ['기타 변경', changes.length - buffs - nerfs]];
  const summary = counts.filter(([, count]) => count).map(([label, count]) => `${label} ${count}건`);
  const highlights = patch.sections.map(patchHighlight).filter(Boolean).slice(0, 3);
  const description = [[patch.version, patch.channel].filter(Boolean).join(' '), ...summary, ...highlights].join(' · ');
  return {
    title: `${patch.version} 패치노트 | ${siteName}`,
    description: description.length > 240 ? `${description.slice(0, 239).trimEnd()}…` : description,
    url: `${origin}/patches/${encodeURIComponent(patch.id)}`,
    image: `${origin}/assets/guild-hall.webp`,
    imageAlt: '미니베르디아 길드 홀',
    card: 'summary_large_image',
  };
}

function classMetadata(item) {
  const skills = item.skills?.slice(0, 3).map(skill => skill.name).filter(Boolean);
  return {
    title: `${item.name} | ${siteName} 직업 도감`,
    description: [item.roles?.join(' · '), item.description, skills?.length && `스킬 ${skills.join(', ')}`].filter(Boolean).join(' · '),
    url: `${origin}/classes/${encodeURIComponent(item.id)}`,
    image: new URL(item.weaponImage || item.image || '/assets/guild-hall.webp', origin).href,
    imageAlt: `${item.name} 직업 무기`,
    card: 'summary',
  };
}

export function sharePage(pathname) {
  const latestPatch = /^\/patches\/?$/.test(pathname);
  const match = pathname.match(/^\/(patches|classes)\/([^/]+)\/?$/);
  if (!latestPatch && !match) return null;

  let id;
  try {
    if (match) id = decodeURIComponent(match[2]);
  } catch {
    return { status: 404 };
  }

  let metadata;
  if (latestPatch || match[1] === 'patches') {
    const patch = latestPatch ? patchNotes.entries[0] : patchNotes.entries.find(item => item.id === id);
    if (patch) metadata = patchMetadata(patch);
  } else {
    const item = gameData.classes.find(entry => entry.id === id);
    if (item) metadata = classMetadata(item);
  }
  return metadata ? { status: 200, metadata } : { status: 404 };
}

export function renderSharePreview(html, metadata) {
  if (!metadata) return html;

  const { title, description, url, image, imageAlt, card } = metadata;
  const escapedTitle = escapeHtml(title);
  const descriptionTag = `<meta name="description" content="${escapeHtml(description)}">`;
  const tags = [
    `<link rel="canonical" href="${escapeHtml(url)}">`,
    ...Object.entries({
      'og:type': 'article',
      'og:site_name': siteName,
      'og:locale': 'ko_KR',
      'og:title': title,
      'og:description': description,
      'og:url': url,
      'og:image': image,
      'og:image:alt': imageAlt,
    }).map(([key, value]) => `<meta property="${key}" content="${escapeHtml(value)}">`),
    ...Object.entries({
      'twitter:card': card,
      'twitter:title': title,
      'twitter:description': description,
      'twitter:image': image,
      'twitter:image:alt': imageAlt,
    }).map(([key, value]) => `<meta name="${key}" content="${escapeHtml(value)}">`),
  ];

  return html
    .replace(/<title>[^<]*<\/title>/i, () => `<title>${escapedTitle}</title>`)
    .replace(/<meta\s+name="description"[^>]*>/i, () => descriptionTag)
    .replace(/<\/head>/i, () => `  ${tags.join('\n  ')}\n</head>`);
}
