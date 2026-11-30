import gameData from './public/game-data.json' with { type: 'json' };
import patchNotes from './public/patch-notes.json' with { type: 'json' };
import weapons from './public/weapons.json' with { type: 'json' };
import relics from './public/relics.json' with { type: 'json' };
import rifts from './public/rifts.json' with { type: 'json' };

const origin = 'https://beryndia.tierroom-bb8916c91d92.workers.dev';
const siteName = '미니베르디아';
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const equipmentArt = {
  weapons: [weapons.weapons, 'final-'],
  relics: [relics.weapons, 'relic-'],
  rifts: [rifts.weapons, 'rift-'],
};

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => entities[character]);
}

function isShareImage(path) {
  return typeof path === 'string' && /^\/assets\/[\w.-]+\.(png|jpe?g|webp)$/i.test(path);
}

function changeImage(route) {
  const match = route?.match(/^#?\/(classes|weapons|relics|rifts)\/([^/?#]+)\/?$/);
  if (!match) return;

  const [, catalog, encodedId] = match;
  let id;
  try {
    id = decodeURIComponent(encodedId);
  } catch {
    return;
  }

  if (catalog === 'classes') {
    const job = gameData.classes.find(item => item.id === id);
    return job?.weaponImage || job?.image;
  }
  const [items, prefix] = equipmentArt[catalog];
  const item = items.find(gear => gear.id === id);
  if (item && item.image !== null) return item.image || `/assets/${prefix}${item.id}.webp`;
}

function patchArt(patch, changes) {
  if (isShareImage(patch.previewImage)) {
    const designedCard = patch.previewImage === `/assets/patch-${patch.id}-preview.png`;
    return {
      image: origin + patch.previewImage,
      imageAlt: patch.previewImageAlt?.trim() || `${patch.version} 패치 주요 변경 사항`,
      card: 'summary_large_image',
      imageProperties: designedCard ? {
        'og:image:type': 'image/png',
        'og:image:width': '1200',
        'og:image:height': '630',
      } : undefined,
    };
  }

  for (const change of changes.toSorted((first, second) => second.items.length - first.items.length)) {
    const path = changeImage(change.route);
    if (isShareImage(path)) return { image: origin + path, imageAlt: `${change.name} 무기`, card: 'summary' };
  }
  return { image: `${origin}/assets/pack-mark.webp`, imageAlt: '미니베르디아 로고', card: 'summary' };
}

function patchMetadata(patch) {
  const changes = patch.sections.flatMap(section => section.changes);
  const buffs = changes.filter(change => change.kind === 'buff').length;
  const nerfs = changes.filter(change => change.kind === 'nerf').length;
  const counts = [['상향', buffs], ['하향', nerfs], ['기타 변경', changes.length - buffs - nerfs]];
  const summary = counts.filter(([, count]) => count).map(([label, count]) => `${label} ${count}건`);
  const url = `${origin}/patches/${encodeURIComponent(patch.id)}`;
  const art = patchArt(patch, changes);
  return {
    title: `${patch.version} 패치노트 | ${siteName}`,
    description: [patch.channel, ...(summary.length ? summary : ['변경 0건'])].filter(Boolean).join(' · '),
    url,
    socialUrl: art.card === 'summary_large_image' ? `${url}?preview=card` : url,
    ...art,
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

  const { title, description, url, socialUrl = url, image, imageAlt, card, imageProperties } = metadata;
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
      'og:url': socialUrl,
      'og:image': image,
      ...imageProperties,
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
