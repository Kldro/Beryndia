import gameData from './public/game-data.json' with { type: 'json' };
import patchNotes from './public/patch-notes.json' with { type: 'json' };
import weapons from './public/weapons.json' with { type: 'json' };
import relics from './public/relics.json' with { type: 'json' };
import rifts from './public/rifts.json' with { type: 'json' };
import bosses from './public/bosses.json' with { type: 'json' };

const origin = 'https://beryndia.tierroom-bb8916c91d92.workers.dev';
const siteName = '미니베르디아';
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const equipmentArt = {
  weapons: { items: weapons.weapons, prefix: 'final-', label: '신화 유물' },
  relics: { items: relics.weapons, prefix: 'relic-', label: '고대 유물' },
  rifts: { items: rifts.weapons, prefix: 'rift-', label: '균열 무기' },
  bosses: { items: bosses.weapons, prefix: 'boss-', label: '보스 무기' },
};
const lists = {
  home: ['미니베르디아 | 시즌 5 연습 가이드', '미니베르디아 직업, 스킬, 공략과 경기 규칙을 한곳에서 확인하세요.', 'vale'],
  classes: ['직업 도감', '직업별 스킬 효과와 해금 레벨, 쿨타임을 확인하세요.', 'hall'],
  'class-guides': ['직업 공략', '직업별 스킬 연계, 스탯 배분과 실전 팁을 찾아보세요.', 'training'],
  guides: ['공략 게시판', '미니베르디아 이용자의 장비 조합과 경기 공략을 확인하세요.', 'strategy'],
  weapons: ['신화 유물 도감', '신화 유물의 조작별 스킬과 쿨타임을 확인하세요.', 'forge'],
  relics: ['고대 유물 도감', '고대 유물의 스킬과 착용 효과를 확인하세요.', 'ruins'],
  rifts: ['균열 무기 도감', '균열 무기의 스킬과 특징을 확인하세요.', 'rift'],
  bosses: ['보스 무기 도감', '보스 무기의 조작별 스킬과 쿨타임을 확인하세요.', 'boss-den'],
  rules: ['미니베르디아 룰북', '경기 진행부터 장비 성장, 보스와 전쟁까지 필요한 규칙을 확인하세요.', 'archive'],
  compare: ['직업·장비 비교', '직업과 장비의 조작별 스킬, 쿨타임을 비교하세요.', 'training'],
  practice: ['스킬 연습장', '직업 무기나 유물을 들고 1인칭 수련장의 허수아비를 상대하세요.', 'training'],
  patches: ['패치노트', '직업과 장비의 최신 밸런스 변경 사항을 확인하세요.', 'observatory'],
};
const ruleArtwork = {
  preparation: 'vale', 'quest-and-class': 'hall', progression: 'forge', bosses: 'rift',
  'advanced-paths': 'ruins', war: 'vale', 'war-law': 'archive',
};
const publicGuides = [...(gameData.publishedGuides || []), ...(gameData.starterGuides || [])];
const notFound = { status: 404 };

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
}

function isShareImage(path) {
  return typeof path === 'string' && /^\/assets\/[\w.-]+\.(png|jpe?g|webp)$/i.test(path);
}

function catalogItem(section, id) {
  const entries = section === 'classes' ? gameData.classes : Object.hasOwn(equipmentArt, section) ? equipmentArt[section].items : [];
  const item = entries.find(entry => entry.id === id);
  return item ? { section, item } : undefined;
}

function catalogSelection(value) {
  const separator = value.indexOf(':');
  if (separator >= 0) return catalogItem(value.slice(0, separator), value.slice(separator + 1));
}

function itemArt({ section, item }) {
  const label = section === 'classes' ? '직업' : equipmentArt[section].label;
  return {
    image: `${origin}/assets/previews/${encodeURIComponent(`${section}-${item.id}.png`)}`,
    imageAlt: `${item.name} ${label === '직업' ? '직업 무기' : label}`,
    card: 'summary',
    imageProperties: { 'og:image:type': 'image/png', 'og:image:width': '520', 'og:image:height': '426' },
  };
}

function sceneArt(scene, alt) {
  return {
    image: `${origin}/assets/previews/beryndia-${scene}.jpg`,
    imageAlt: alt,
    card: 'summary_large_image',
    imageProperties: { 'og:image:type': 'image/jpeg', 'og:image:width': '1200', 'og:image:height': '630' },
  };
}

function canonicalUrl(section, id, params) {
  const path = section === 'home' ? '/' : `/${section}${id ? `/${encodeURIComponent(id)}` : ''}`;
  return `${origin}${path}${params?.size ? `?${params}` : ''}`;
}

function boundedQuery(query, keys) {
  const values = new URLSearchParams();
  for (const key of keys) {
    const value = query.get(key)?.trim();
    if (value) values.set(key, value.slice(0, 150));
  }
  return values;
}

function listMetadata(section, url) {
  const [title, description, art] = lists[section];
  return {
    title: section === 'home' ? title : `${title} | ${siteName}`,
    description,
    url,
    type: 'website',
    ...sceneArt(art, `${siteName} ${section === 'home' ? '풍경' : title}`),
  };
}

function changeImage(route) {
  const match = route?.match(/^#?\/(classes|weapons|relics|rifts|bosses)\/([^/?#]+)\/?$/);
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
  const { items, prefix } = equipmentArt[catalog];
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

function catalogMetadata(selection) {
  const { section, item } = selection;
  const label = section === 'classes' ? '직업' : equipmentArt[section].label;
  const skills = (item.skills || []).filter(skill => skill.stage !== '고대' && skill.stage !== '기본').slice(0, 3).map(skill => skill.name).filter(Boolean);
  return {
    title: `${item.name} | ${siteName} ${label} 도감`,
    description: [item.roles?.join(' · '), item.description, skills?.length && `스킬 ${skills.join(', ')}`].filter(Boolean).join(' · '),
    url: canonicalUrl(section, item.id),
    ...itemArt(selection),
  };
}

function comparisonMetadata(query) {
  const params = new URLSearchParams();
  const selections = [];
  for (const key of ['left', 'right']) {
    const value = query.get(key);
    if (!value) continue;
    const selection = catalogSelection(value);
    if (!selection) return;
    params.set(key, `${selection.section}:${selection.item.id}`);
    selections.push(selection);
  }

  const url = canonicalUrl('compare', undefined, params);
  if (!selections.length) return listMetadata('compare', url);
  const names = selections.map(({ item }) => item.name);
  const pair = names.join(' vs ');
  const art = selections.length === 2 ? {
    image: `${origin}/previews/compare?${params}`,
    imageAlt: `${names.join('와 ')} 스킬 비교`,
    card: 'summary_large_image',
    imageProperties: { 'og:image:type': 'image/png', 'og:image:width': '1200', 'og:image:height': '630' },
  } : itemArt(selections[0]);
  const types = selections.map(({ section }) => section === 'classes' ? '직업' : equipmentArt[section].label);
  return {
    title: `${pair} 스킬 비교 | ${siteName}`,
    description: `${types.join(' · ')} · 조작별 스킬 효과, 발동 조건과 쿨타임`,
    url,
    ...art,
  };
}

function practiceMetadata(query) {
  const duel = query.get('mode') === 'duel';
  const initialItem = catalogSelection(query.get('item') || '');
  const initial = !duel || initialItem?.section === 'classes' ? initialItem : undefined;
  const params = new URLSearchParams();
  if (duel) params.set('mode', 'duel');
  const bosses = new Map();
  if (!duel) {
    for (const entry of [initial, ...query.getAll('boss').map(catalogSelection)]) {
      if (entry?.section === 'bosses') bosses.set(entry.item.id, entry);
    }
  }
  const selection = initial || bosses.values().next().value;
  if (!selection) return duel ? {
    title: `AI 대련 | ${siteName}`,
    description: '직업 무기와 고대 유물을 골라 AI 상대와 1대1로 겨루세요.',
    url: canonicalUrl('practice', undefined, params),
    ...sceneArt('training', '베르디아 대련장'),
  } : listMetadata('practice', canonicalUrl('practice'));
  const { item, section } = selection;
  const secondary = section === 'classes' ? catalogSelection(query.get('secondary') || '') : undefined;
  params.set('item', `${section}:${item.id}`);
  const names = [item.name];
  if (secondary && (secondary.section === 'relics' || (!duel && secondary.section === 'rifts'))) {
    params.set('secondary', `${secondary.section}:${secondary.item.id}`);
    names.push(secondary.item.name);
  }
  if (section === 'bosses') bosses.delete(item.id);
  for (const boss of bosses.values()) {
    params.append('boss', `bosses:${boss.item.id}`);
    names.push(boss.item.name);
  }
  const titleNames = names.slice(0, 2).join(' + ') + (names.length > 2 ? ` 외 ${names.length - 2}개` : '');
  if (duel) return {
    title: `${titleNames} AI 대련 | ${siteName}`,
    description: `${titleNames} 장비로 AI 상대와 1대1로 겨루세요.`,
    url: canonicalUrl('practice', undefined, params),
    ...itemArt(selection),
  };
  return {
    title: `${titleNames} 스킬 연습장 | ${siteName}`,
    description: names.length > 1 ? `1인칭 수련장에서 ${titleNames} 스킬과 무기 전환을 연습하세요.`
      : `1인칭 수련장에서 ${item.name} 스킬을 연습하세요.`,
    url: canonicalUrl('practice', undefined, params),
    ...itemArt(selection),
  };
}

function guideBoardMetadata(section, id, query) {
  const newGuide = section === 'guides' && id === 'new';
  const job = catalogItem('classes', section === 'class-guides' && id ? id : query.get('class'));
  const catalog = query.get('catalog');
  const gear = Object.hasOwn(equipmentArt, catalog) ? catalogItem(catalog, query.get('equipment')) : undefined;
  const params = boundedQuery(query, newGuide ? [] : ['q', 'scope']);
  const selectedJob = newGuide && gear?.section === 'weapons' ? undefined : job;
  const selectedCatalog = Object.hasOwn(equipmentArt, catalog) && !(selectedJob && catalog === 'weapons') && (!newGuide || gear) ? catalog : undefined;
  const selectedGear = selectedCatalog ? gear : undefined;

  if (selectedJob && section === 'guides') params.set('class', selectedJob.item.id);
  if (selectedCatalog) params.set('catalog', selectedCatalog);
  if (selectedGear) params.set('equipment', selectedGear.item.id);

  const url = canonicalUrl(section, id, params);
  const names = [selectedJob?.item.name, selectedGear?.item.name || equipmentArt[selectedCatalog]?.label].filter(Boolean);
  const title = [...names, newGuide ? '공략 작성' : '공략'].join(' ');
  const base = listMetadata(section, url);
  if (!names.length && !newGuide) return base;
  const selection = selectedGear || selectedJob;
  return {
    ...base,
    title: `${title} | ${siteName}`,
    description: newGuide ? '스킬 연계, 장비 조합, 경기 운영 팁을 공략으로 작성하세요.' : base.description,
    ...(selection ? itemArt(selection) : {}),
  };
}

async function guideMetadata(id, readGuide) {
  if (!/^[\w-]{1,100}$/.test(id)) return;
  const guide = publicGuides.find(item => item.id === id) || await readGuide?.(id);
  if (!guide || guide.localDraft || guide.published === false || typeof guide.title !== 'string' || !guide.title.trim()) return;
  const job = catalogItem('classes', guide.classId);
  const gear = catalogItem(guide.equipment?.catalog, guide.equipment?.id);
  const selection = gear || job;
  const details = [guide.author && `${guide.author} 작성`, job?.item.name, gear?.item.name].filter(Boolean);
  return {
    title: `${guide.title.trim()} | ${siteName} 공략`,
    description: details.join(' · ') || '미니베르디아 공략 게시판',
    url: canonicalUrl('guides', id),
    ...(selection ? itemArt(selection) : sceneArt('strategy', '미니베르디아 공략 게시판')),
  };
}

async function pageMetadata(section, id, query, readGuide) {
  if (section === 'home') return id ? undefined : listMetadata(section, canonicalUrl(section));
  if (section === 'compare') return id ? undefined : comparisonMetadata(query);
  if (section === 'practice') return id ? undefined : practiceMetadata(query);
  if (section === 'patches') {
    const patch = id ? patchNotes.entries.find(item => item.id === id) : patchNotes.entries[0];
    return patch ? patchMetadata(patch) : id ? undefined : listMetadata(section, canonicalUrl(section));
  }
  if (section === 'rules') {
    if (id) return;
    const chapter = query.get('chapter');
    if (!chapter) return listMetadata(section, canonicalUrl(section));
    const rule = gameData.rules.find(item => item.id === chapter);
    if (rule) return {
      title: `${rule.title} | ${siteName} 룰북`,
      description: rule.summary,
      url: canonicalUrl(section, undefined, new URLSearchParams({ chapter })),
      ...sceneArt(ruleArtwork[chapter] || 'archive', `${rule.title} 룰북 삽화`),
    };
    return;
  }
  if (section === 'guides') return id && id !== 'new' ? guideMetadata(id, readGuide) : guideBoardMetadata(section, id, query);
  if (section === 'class-guides') {
    if (!id) return listMetadata(section, canonicalUrl(section, id, boundedQuery(query, ['q', 'role'])));
    if (catalogItem('classes', id)) return guideBoardMetadata(section, id, query);
    return;
  }
  if (!id) return listMetadata(section, canonicalUrl(section, id, boundedQuery(query, ['q', 'role', 'category'])));
  const selection = catalogItem(section, id);
  if (selection) return catalogMetadata(selection);
}

export async function sharePage(input, readGuide) {
  const url = new URL(input, origin);
  const [rawSection, encodedId, ...extra] = url.pathname.replace(/\/$/, '').slice(1).split('/');
  const section = rawSection || 'home';
  if (!Object.hasOwn(lists, section) || rawSection === 'home') return null;
  if (extra.length) return notFound;

  let id;
  try {
    if (encodedId) id = decodeURIComponent(encodedId);
  } catch {
    return notFound;
  }
  const metadata = await pageMetadata(section, id, url.searchParams, readGuide);
  return metadata ? { status: 200, metadata } : notFound;
}

export function renderSharePreview(html, metadata) {
  if (!metadata) return html;

  const { title, description, url, socialUrl = url, image, imageAlt, card, imageProperties, type = 'article' } = metadata;
  const escapedTitle = escapeHtml(title);
  const descriptionTag = `<meta name="description" content="${escapeHtml(description)}">`;
  const tags = [
    `<link rel="canonical" href="${escapeHtml(url)}">`,
    ...Object.entries({
      'og:type': type,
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
