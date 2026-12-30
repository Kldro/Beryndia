const icons = {
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  book: '<path d="M4 5.5c2.8-1.1 5.4-.9 8 1.2v13c-2.6-2.1-5.2-2.3-8-1.2v-13Zm16 0c-2.8-1.1-5.4-.9-8 1.2v13c2.6-2.1 5.2-2.3 8-1.2v-13Z"/>',
  sword: '<path d="m4 20 5-5m-3-3 6 6m-3-3L20 4h-5L6.5 12.5M20 4v5l-8.5 8.5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  link: '<path d="m10 13 4-4m-6 6-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4"/>',
  pen: '<path d="m5 15-1 5 5-1L20 8l-4-4L5 15Zm8.6-8.6 4 4"/>',
  guide: '<path d="M6 3h9l4 4v14H6V3Zm8 0v5h5M9 12h7m-7 4h7"/>',
  bookmark: '<path d="M6 4h12v16l-6-4-6 4z"/>',
  'bookmark-remove': '<path d="M6 4h12v16l-6-4-6 4zM9.5 10h5"/>',
  history: '<path d="M4 12a8 8 0 1 1 3 6.2M4 6v6h6m2-5v5l3 2"/>',
  spark: '<path d="M12 2.5 13.9 9l6.6 3-6.6 2.5L12 21l-2-6.5L3.5 12 10 9 12 2.5Z"/>',
  'mouse-left': '<rect x="6" y="2.5" width="12" height="19" rx="6"/><path d="M12 3v7M6 10h12"/><path d="M12 3a6 6 0 0 0-6 6v1h6Z" fill="currentColor" stroke="none"/>',
  'mouse-right': '<rect x="6" y="2.5" width="12" height="19" rx="6"/><path d="M12 3v7M6 10h12"/><path d="M12 3a6 6 0 0 1 6 6v1h-6Z" fill="currentColor" stroke="none"/>',
};

const roles = { 근거리: 'melee', 원거리: 'range', 마법: 'magic', 지원: 'support', 기동: 'mobility', '군중 제어': 'control' };
const roleImages = { 근거리: 'sword', 원거리: 'bow', 마법: 'wand', 지원: 'staff' };
const roleFilterImages = {
  전체: 'pack-book', 근거리: 'pack-sword-gold', 원거리: 'pack-bow', 마법: 'pack-wand',
  지원: 'staff', 기동: 'arrow', '군중 제어': 'ice-eye',
};
const featuredClassIds = ['알타이르', '에티델', '클레릭'];
const practicePaths = [
  { chapter: 'quest-and-class', title: '첫 전직' },
  { chapter: 'progression', title: '장비와 성장' },
  { chapter: 'bosses', title: '보스 공략' },
  { chapter: 'war-law', title: '전쟁 법전' },
];
const homeLibrary = [
  { path: '#/class-guides', title: '직업 공략', description: '직업별 빌드', image: 'beryndia-training.webp', scene: true },
  { path: '#/guides', title: '공략 게시판', description: '유저 빌드와 스탯', image: 'beryndia-strategy.webp', scene: true },
  { path: '#/classes', title: '직업 도감', description: '스킬 효과와 쿨타임', image: 'weapon-etidel.webp' },
  { path: '#/weapons', title: '장비 도감', description: '신화 · 고대 · 균열 · 보스', image: 'final-sea-axe.webp' },
  { path: '#/rules', title: '룰북', description: '전직부터 전쟁까지', image: 'beryndia-archive.webp', scene: true },
  { path: '#/patches', title: '패치노트', description: '최신 밸런스 변경', image: 'beryndia-observatory.webp', scene: true },
];
const ruleArtwork = {
  preparation: 'vale', 'quest-and-class': 'hall', progression: 'forge',
  bosses: 'rift', 'advanced-paths': 'ruins', war: 'vale', 'war-law': 'archive',
};
const serverAddress = 'beryndia.mcv.kr';
const serverDownloads = [
  { label: '리소스팩 다운로드', url: 'https://drive.google.com/file/d/1cMzD7B74RhjjhX8lgdfBu1WtXFK5b8DC/view?usp=sharing' },
  { label: '모드 다운로드', url: 'https://drive.google.com/file/d/1Cfy2KKYeWeFxq6CvxMRoH8zQCWidPgHB/view?usp=sharing' },
];
const guideStats = { strength: '힘', agility: '민첩', adventure: '모험' };
const dateFormat = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeZone: 'Asia/Seoul' });
const main = document.querySelector('#main');
const atmosphere = document.querySelector('.site-atmosphere');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const pointerEffects = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)');
const hexColor = /^#[0-9a-f]{6}$/i;
const localSite = globalThis.beryndiaOffline;
const siteAudioReady = Promise.all([
  localSite ? import('data:text/javascript;charset=utf-8,' + encodeURIComponent(localSite.siteAudioModule)) : import('./site-audio.js'),
  request('/arena-audio.json').catch(() => ({})),
]).then(([{ createSiteAudio }, publicEffects]) => {
  const audio = createSiteAudio(assetUrl, { publicEffects, async importEffects(file) {
    const [{ importArenaAudio }, reference] = await Promise.all([
      localSite ? import('data:text/javascript;charset=utf-8,' + encodeURIComponent(localSite.audioImportModule)) : import('./arena-audio-import.js'),
      request('/arena-audio-paths.json'),
    ]);
    return importArenaAudio(file, reference);
  } });
  audio.mount(document.querySelector('[data-site-audio]'));
  return audio;
}).catch(error => {
  console.error('소리 설정을 불러오지 못했어요.', error);
});
const publicSite = 'https://beryndia.tierroom-bb8916c91d92.workers.dev';
const siteTitle = '미니베르디아 | 시즌 5 연습 가이드';
const sharePathPattern = /^(?:\/|\/(?:(?:classes|class-guides|weapons|relics|rifts|bosses|guides|patches)(?:\/[^/]+)?|rules|compare|practice)\/?)$/;
const useSharePaths = !localSite && (location.origin === publicSite || ['localhost', '127.0.0.1'].includes(location.hostname));
const sharedGuides = location.hostname === 'kldro.github.io' ? globalThis.beryndiaSharedGuides : undefined;
const directGuides = location.protocol === 'https:' ? globalThis.beryndiaGuideStore : undefined;
const publicGuideIssues = 'https://github.com/Kldro/Beryndia/issues';
const duelPath = '#/practice?mode=duel';
let gameData;
let patchNotes;
const equipmentCatalogs = {
  weapons: { route: '#/weapons', label: '신화 유물', asset: 'final-', featured: 'sea-axe' },
  relics: { route: '#/relics', label: '고대 유물', asset: 'relic-', featured: 'ercanis' },
  rifts: { route: '#/rifts', label: '균열 무기', asset: 'rift-', featured: 'steelline' },
  bosses: { route: '#/bosses', label: '보스 무기', asset: 'boss-', featured: 'greymore', rule: 'bosses' },
};
const atmosphericPages = new Set(['home', 'guides', 'classes', 'class-guides', 'rules', 'patches', 'compare', 'practice', ...Object.keys(equipmentCatalogs)]);
const equipmentData = new Map();
let pageSequence = 0;
let renderedUrl;
let renderedEntry;
let renderedPage;
let entrySequence = 0;
const pagePositions = new Map();
let skillObserver;
let practiceCleanup;

function icon(name) {
  return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (icons[name] || '') + '</svg>';
}

function escape(value) {
  const replacements = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, character => replacements[character]);
}

function catalogName(name, { nameColor, nameColors = [] } = {}, className = '') {
  const palette = nameColors.filter(color => hexColor.test(color));
  const label = escape(name);
  const tone = hexColor.test(nameColor) ? nameColor : palette[0] && `color-mix(in srgb, ${palette[0]} 34%, #fff7e9)`;
  if (!tone) return className ? `<span class="${className}">${label}</span>` : label;

  const mark = palette.length > 1
    ? ';--name-mark:linear-gradient(' + palette.map(color => `color-mix(in srgb, ${color} 60%, #fff7e9)`).join(', ') + ')'
    : '';
  const classes = className ? 'catalog-name ' + className : 'catalog-name';
  return `<span class="${classes}" style="--name-tone:${tone}${mark}">${label}</span>`;
}

function normalizeCatalogQuery(value) {
  return String(value ?? '').toLocaleLowerCase('ko').replace(/\s+/g, '');
}

function idPath(value) {
  return encodeURIComponent(value);
}

function appHref(path) {
  return useSharePaths && path.startsWith('#/') ? path.slice(1) : path;
}

function goToRoute(path) {
  const destination = new URL(appHref(path), location.href);
  if (destination.href === location.href) return false;
  history.pushState(null, '', destination);
  render({ focus: true });
  return true;
}

function replaceRoute(path) {
  history.replaceState(history.state, '', appHref(path));
  renderedUrl = location.href;
}

function historyEntry() {
  if (history.state?.beryndiaEntry) return history.state.beryndiaEntry;
  const entry = `${performance.timeOrigin}:${++entrySequence}`;
  history.replaceState({ ...history.state, beryndiaEntry: entry }, '');
  return entry;
}

function rememberPosition() {
  if (!renderedEntry) return;
  const focused = document.activeElement?.closest('main a[href]');
  pagePositions.set(renderedEntry, { y: window.scrollY, href: focused?.getAttribute('href') });
}

function restorePagePosition(position, focus, pending, sequence) {
  const locateLink = () => position?.href && [...main.querySelectorAll('a[href]')].find(link =>
    appHref(link.getAttribute('href')) === appHref(position.href));
  const link = locateLink();
  if (focus) (link || main).focus({ preventScroll: true });
  window.scrollTo({ top: position?.y || 0, behavior: 'instant' });
  if (!position || !pending || (window.scrollY >= position.y - 1 && (!position.href || link))) return;

  const initialY = window.scrollY;
  pending.then(() => {
    if (sequence !== pageSequence || Math.abs(window.scrollY - initialY) > 1) return;
    if (document.activeElement === main) locateLink()?.focus({ preventScroll: true });
    window.scrollTo({ top: position.y, behavior: 'instant' });
  }).catch(() => {});
}

function enablePublicLinks() {
  if (!useSharePaths) return;
  const links = 'a[href^="#/"]';
  const update = link => {
    const path = link.getAttribute('href').slice(1);
    if (sharePathPattern.test(path.split('?')[0])) link.setAttribute('href', path);
  };
  document.querySelectorAll(links).forEach(update);
  new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches(links)) update(node);
        node.querySelectorAll(links).forEach(update);
      }
    }
  }).observe(document.body, { childList: true, subtree: true });

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href^="/"]');
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || url.hash || !sharePathPattern.test(url.pathname)) return;
    event.preventDefault();
    goToRoute(url.pathname + url.search);
  });
}

function classById(id) {
  return gameData.classes.find(item => item.id === id);
}

function dateLabel(value) {
  const date = new Date(value);
  return value && !Number.isNaN(date.valueOf()) ? dateFormat.format(date) : '';
}

function assetUrl(path) {
  return localSite?.assets[path] || path;
}

const libraryKey = 'beryndia-library-v1';

function readLibrary(value) {
  const empty = { saved: [], recent: [] };
  try {
    const data = JSON.parse(value ?? localStorage.getItem(libraryKey));
    if (!data) return empty;
    const valid = entry => typeof entry?.path === 'string' && entry.path.startsWith('#/') &&
      sharePathPattern.test(entry.path.slice(1).split('?')[0]) &&
      typeof entry.title === 'string' && typeof entry.label === 'string' &&
      typeof entry.image === 'string' && /^\/assets\/[\w.-]+\.(?:png|jpe?g|webp)$/i.test(entry.image);
    for (const key of ['saved', 'recent']) {
      if (Array.isArray(data[key])) empty[key] = data[key].filter(valid);
    }
  } catch {
    return empty;
  }
  return empty;
}

let library = readLibrary();

function saveLibrary() {
  try {
    localStorage.setItem(libraryKey, JSON.stringify(library));
    return true;
  } catch {
    return false;
  }
}

function bookmarkButton() {
  return `<button type="button" class="button button-outline bookmark-toggle" data-bookmark aria-label="보관" aria-pressed="false">${icon('bookmark')} <span>보관</span></button>`;
}

function syncBookmark(button, path) {
  const saved = library.saved.some(page => page.path === path);
  button.setAttribute('aria-pressed', String(saved));
  button.querySelector('span').textContent = saved ? '보관됨' : '보관';
}

function bindLibraryPage(entry) {
  const button = main.querySelector('[data-bookmark]');
  if (!button) return;
  const currentEntry = typeof entry === 'function' ? entry : () => entry;
  function refresh(recordVisit = false) {
    const page = currentEntry();
    if (!page) return;
    button.dataset.bookmark = page.path;
    if (recordVisit && (library.recent[0]?.path !== page.path || library.recent[0]?.title !== page.title)) {
      library.recent = [page, ...library.recent.filter(recent => recent.path !== page.path)].slice(0, 12);
      saveLibrary();
    }
    syncBookmark(button, page.path);
  }
  refresh(true);
  button.addEventListener('click', () => {
    const page = currentEntry();
    if (!page) return;
    const removing = button.getAttribute('aria-pressed') === 'true';
    library.saved = library.saved.filter(saved => saved.path !== page.path);
    if (!removing) library.saved.unshift(page);
    const stored = saveLibrary();
    syncBookmark(button, page.path);
    document.querySelector('#library-status').textContent = removing ? '보관을 해제했어요.' :
      stored ? '내 보관함에 추가했어요.' : '이 탭에서 보관했어요.';
  });
  return refresh;
}

function bindLibrary() {
  const trigger = document.querySelector('[data-library-open]');
  const dialog = document.createElement('dialog');
  dialog.className = 'global-search personal-library';
  dialog.setAttribute('aria-labelledby', 'library-title');
  dialog.innerHTML = `<div class="global-search-head">
    <h2 id="library-title"><img src="${escape(assetUrl('/assets/pack-book-written.png'))}" alt="">내 보관함</h2>
    <button type="button" class="global-search-close" autofocus>닫기</button>
  </div>
  <div class="library-tabs" role="group" aria-label="보관함 보기">
    <button type="button" class="button" data-library-view="saved" aria-pressed="true">${icon('bookmark')} 보관한 페이지</button>
    <button type="button" class="button" data-library-view="recent" aria-pressed="false">${icon('history')} 최근 본 페이지</button>
  </div>
  <p class="visually-hidden" role="status"></p>
  <div class="global-search-results library-results"></div>`;
  const views = [...dialog.querySelectorAll('[data-library-view]')];
  const results = dialog.querySelector('.library-results');
  const status = dialog.querySelector('[role="status"]');
  let view = 'saved';

  function draw() {
    const saved = view === 'saved';
    views.forEach(button => button.setAttribute('aria-pressed', String(view === button.dataset.libraryView)));
    results.innerHTML = library[view].map(({ path, title, label, image }, index) =>
      `<div class="library-row"><a class="global-search-result" href="${escape(path)}">
        <img class="global-search-art" src="${escape(assetUrl(image))}" alt="" loading="lazy">
        <span><strong>${escape(title)}</strong><small>${escape(label)}</small></span>${icon('right')}
      </a>${saved ? `<button type="button" class="library-remove" data-library-remove="${index}" aria-label="${escape(title)} 보관 해제" title="보관 해제">${icon('bookmark-remove')}</button>` : ''}</div>`
    ).join('') || (saved ? empty('보관한 페이지가 없어요', '공략이나 도감에서 보관 버튼을 눌러 담아 보세요.') :
      empty('최근 본 페이지가 없어요', '읽었던 공략과 도감을 여기에서 다시 열 수 있어요.'));
  }

  trigger.addEventListener('click', () => {
    if (dialog.open) return;
    status.textContent = '';
    draw();
    dialog.showModal();
  });
  dialog.querySelector('.global-search-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
    const link = event.target.closest('a');
    if (link && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) dialog.close();
    const tab = event.target.closest('[data-library-view]');
    if (tab && view !== tab.dataset.libraryView) {
      view = tab.dataset.libraryView;
      draw();
      results.scrollTop = 0;
    }
    const remove = event.target.closest('[data-library-remove]');
    if (!remove) return;
    const index = Number(remove.dataset.libraryRemove);
    const [removed] = library.saved.splice(index, 1);
    saveLibrary();
    draw();
    const next = results.querySelectorAll('[data-library-remove]');
    (next[Math.min(index, next.length - 1)] || views[0]).focus({ preventScroll: true });
    status.textContent = `${removed.title} 보관을 해제했어요.`;
    const bookmark = main.querySelector('[data-bookmark]');
    if (bookmark) syncBookmark(bookmark, bookmark.dataset.bookmark);
  });
  window.addEventListener('storage', event => {
    if (event.key !== libraryKey && event.key !== null) return;
    library = readLibrary(event.newValue);
    const bookmark = main.querySelector('[data-bookmark]');
    if (bookmark) syncBookmark(bookmark, bookmark.dataset.bookmark);
    if (dialog.open) {
      const index = [...results.querySelectorAll('a, button')].indexOf(document.activeElement);
      draw();
      if (index > -1) (results.querySelectorAll('a, button')[index] || views.find(button => button.dataset.libraryView === view)).focus();
    }
  });
  document.body.append(dialog);
}

function shareControls({ linkOnly = false } = {}) {
  return `<div class="share-controls" role="group" aria-label="공유 및 보관">
    ${bookmarkButton()}
    ${linkOnly ? '' : `<button type="button" class="button button-outline" data-share="message">${icon('copy')} 메시지 복사</button>`}
    <button type="button" class="button button-outline" data-share="link">${icon('link')} 링크 복사</button>
    <p class="share-status" role="status"></p>
    <textarea class="share-fallback" aria-label="공유 내용" rows="4" readonly hidden></textarea>
  </div>`;
}

function bindShareControls(path, message) {
  const controls = main.querySelector('.share-controls');
  const status = controls.querySelector('.share-status');
  const fallback = controls.querySelector('.share-fallback');
  controls.querySelectorAll('[data-share]').forEach(button => {
    button.addEventListener('click', async () => {
      const type = button.dataset.share;
      const value = type === 'link' ? publicSite + (typeof path === 'function' ? path() : path) : message;
      try {
        await navigator.clipboard.writeText(value);
        fallback.hidden = true;
        status.textContent = type === 'link' ? '공유 링크를 복사했어요.' : '채팅에 붙여넣을 내용을 복사했어요.';
      } catch {
        fallback.value = value;
        fallback.hidden = false;
        fallback.focus();
        fallback.select();
        status.textContent = '선택된 내용을 복사해 주세요.';
      }
    });
  });
}

async function request(path, options) {
  if (localSite) return localSite.request(path, options);
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.');
  return data;
}

function titleBlock(title, subtitle, action = '') {
  return `<div class="page-heading"><div><h1>${escape(title)}</h1><p>${escape(subtitle)}</p></div>${action}</div>`;
}

function empty(title, description) {
  return `<div class="empty"><strong>${escape(title)}</strong><p>${escape(description)}</p></div>`;
}

function backLink(route, label) {
  return `<a class="back-link" href="${route}">${icon('left')}${escape(label)}</a>`;
}

function guideFormPath(classId, equipment) {
  const query = new URLSearchParams();
  if (classId) query.set('class', classId);
  if (equipment) {
    query.set('catalog', equipment.catalog);
    query.set('equipment', equipment.id);
  }
  return '#/guides/new' + (query.size ? '?' + query : '');
}

function guideAction(classId, equipment) {
  return `<a class="button button-accent" href="${guideFormPath(classId, equipment)}">${icon('pen')} 공략 작성</a>`;
}

function equipmentGuidePath(equipment) {
  return '#/guides?' + new URLSearchParams({ catalog: equipment.catalog, equipment: equipment.id });
}

function guideEquipment(catalog, id) {
  return equipmentData.get(catalog)?.weapons.find(item => item.id === id);
}

function guideCatalogs(hideMythic = false) {
  return Object.keys(equipmentCatalogs).filter(id => equipmentData.has(id) && !(hideMythic && id === 'weapons'));
}

function roleClass(role) {
  return 'role-' + (roles[role] || 'melee');
}

function roleLabels(item) {
  return `<div class="role-labels">${item.roles.map(role =>
    `<span class="role-label ${roleClass(role)}">${escape(role)}</span>`).join('')}</div>`;
}

function artworkSource(item) {
  const fallback = '/assets/' + (roleImages[item.roles[0]] || 'sword') + '.png';
  return item.weaponImage || item.image || fallback;
}

function artwork(item) {
  const weaponClass = item.weaponImage ? ' weapon-art' : '';
  return `<span class="card-art${weaponClass}"><img src="${escape(assetUrl(artworkSource(item)))}" alt="" loading="lazy"></span>`;
}

function guidePickerTrigger(type) {
  return `<button type="button" class="guide-picker-trigger" data-guide-picker="${type}" aria-haspopup="dialog"></button>`;
}

function updateGuidePicker(trigger, label, value, image, item) {
  trigger.innerHTML = `
    ${image ? `<img src="${escape(assetUrl(image))}" alt="">` : ''}
    <span><span class="guide-picker-label">${label}</span>${catalogName(value, item, 'guide-picker-value')}</span>
    ${icon('right')}`;
}

function openGuidePicker({ selected, emptyLabel, catalogs, allowCategory = false, includeClasses = false, subject = '비교 대상', choose }) {
  const equipment = Boolean(catalogs);
  const tabs = includeClasses ? ['all', ...catalogs] : catalogs || [];
  let catalog = includeClasses ? 'all' : selected.catalog || catalogs?.[0] || '';
  const categoryLabel = id => id === 'all' ? '전체' : equipmentCatalogs[id]?.label || '직업';
  const title = includeClasses ? subject + ' 선택' : equipment ? '장비 선택' : '직업 선택';
  const focusSearch = includeClasses && matchMedia('(pointer: fine)').matches;
  const dialog = document.createElement('dialog');
  dialog.className = 'guide-picker';
  dialog.setAttribute('aria-labelledby', 'guide-picker-title');
  dialog.innerHTML = `<div class="guide-picker-head">
    <h2 id="guide-picker-title">${title}</h2>
    <button type="button" class="guide-picker-close"${focusSearch ? '' : ' autofocus'}>닫기</button>
  </div><div class="guide-picker-body">
      <label class="directory-search guide-picker-search">${icon('search')}
        <input type="search" placeholder="${includeClasses ? '직업·장비 이름 검색' : equipment ? '장비 이름 검색' : '직업 이름 검색'}" aria-label="${includeClasses ? '직업·장비 이름 검색' : equipment ? '장비 이름 검색' : '직업 이름 검색'}"${focusSearch ? ' autofocus' : ''}>
      </label>
      ${equipment ? `<div class="filters guide-picker-catalogs" role="group" aria-label="${includeClasses ? subject + ' 분류' : '장비 종류'}">
        ${tabs.map(id => `<button type="button" class="filter" data-picker-catalog="${id}">${categoryLabel(id)}</button>`).join('')}
      </div>` : ''}
      <div class="guide-picker-actions">
        <button type="button" class="guide-picker-clear" data-picker-clear>${emptyLabel}</button>
        ${allowCategory && equipment ? '<button type="button" class="guide-picker-clear" data-picker-category data-picker-id=""></button>' : ''}
      </div>
      <p class="guide-picker-status" role="status"></p>
      <div class="guide-picker-grid"></div>
  </div>`;
  const body = dialog.querySelector('.guide-picker-body');
  const search = body.querySelector('input');
  const status = body.querySelector('.guide-picker-status');
  const grid = body.querySelector('.guide-picker-grid');
  const categories = body.querySelectorAll('[data-picker-catalog]');
  const categoryButton = body.querySelector('[data-picker-category]');

  function drawOptions() {
    const term = normalizeCatalogQuery(search.value);
    const visible = catalog === 'all' ? catalogs : [catalog];
    const matches = visible.flatMap(id => {
      const choice = equipmentCatalogs[id];
      const items = choice ? equipmentData.get(id)?.weapons || [] : gameData.classes;
      return items.filter(item => [item.name, ...(item.aliases || [])].some(name => normalizeCatalogQuery(name).includes(term)))
        .map(item => ({ id, choice, item }));
    });
    grid.innerHTML = matches.map(({ id, choice, item }) => `<button type="button" class="guide-picker-option ${roleClass(item.roles[0])}" data-picker-id="${escape(item.id)}" data-picker-item-catalog="${id}" aria-pressed="${selected.id === item.id && (!equipment || selected.catalog === id)}">
          ${choice ? equipmentArtwork(item, choice) : artwork(item)}
          ${catalog === 'all' ? `<span>${catalogName(item.name, item)}<small class="guide-picker-item-category">${categoryLabel(id)}</small></span>` : catalogName(item.name, item)}
        </button>`).join('');
    const message = matches.length ? `검색 결과 ${matches.length}개` : '검색 결과가 없습니다.';
    status.textContent = term ? message : '';
  }

  function drawCatalog() {
    categories.forEach(button => {
      const active = button.dataset.pickerCatalog === catalog;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (categoryButton) {
      const selection = equipmentCatalogs[catalog];
      categoryButton.hidden = !selection;
      categoryButton.textContent = selection ? selection.label + ' 전체 보기' : '';
    }
    drawOptions();
  }

  body.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.pickerCatalog) {
      catalog = button.dataset.pickerCatalog;
      drawCatalog();
      return;
    }
    dialog.close();
    choose({ catalog: button.hasAttribute('data-picker-clear') ? '' : button.dataset.pickerItemCatalog ?? catalog, id: button.dataset.pickerId || '' });
  });
  search.addEventListener('input', drawOptions);
  search.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.close();
    } else if (event.key === 'Enter' && grid.childElementCount === 1) {
      event.preventDefault();
      grid.firstElementChild.click();
    }
  });
  if (includeClasses) body.addEventListener('keydown', event => {
    const direction = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!direction || event.isComposing || (event.target !== search && !grid.contains(event.target))) return;
    const options = [...grid.children];
    if (!options.length) return;
    event.preventDefault();
    const current = options.indexOf(event.target);
    const next = current < 0 ? (direction > 0 ? options[0] : options.at(-1)) : options[current + direction];
    (next || search).focus();
  });
  dialog.querySelector('.guide-picker-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  drawCatalog();
  main.append(dialog);
  dialog.showModal();
}

function classGuidePath(id) {
  return '#/class-guides' + (id ? '/' + idPath(id) : '');
}

function compareAction(item) {
  return `<a class="button button-outline compare-action" href="${comparePath(item)}">${icon('sword')} 스킬 비교</a>`;
}

function practicePath(selection) {
  return '#/practice' + (selection?.catalog && selection.id
    ? '?' + new URLSearchParams({ item: `${selection.catalog}:${selection.id}` }) : '');
}

function practiceAction(selection) {
  return `<a class="button button-outline practice-action" href="${practicePath(selection)}">${icon('history')} 스킬 연습</a>`;
}

function classCard(item, area) {
  const guides = area === 'guides';
  const href = guides ? classGuidePath(item.id) : '#/classes/' + idPath(item.id);
  return `<a class="class-card ${roleClass(item.roles[0])}" href="${href}"${guides ? '' : ' data-codex-transition'}>
    ${artwork(item)}
    <div class="card-body">
      <div class="card-title"><h3>${catalogName(item.name, item)}</h3>${icon('right')}</div>
      ${roleLabels(item)}
      ${guides ? '' : `<p>${escape(item.description)}</p>`}
    </div>
  </a>`;
}

function guideBuild(guide) {
  const job = classById(guide.classId);
  const catalog = equipmentCatalogs[guide.equipment?.catalog];
  const gear = guideEquipment(guide.equipment?.catalog, guide.equipment?.id);
  const tone = job?.roles[0] || gear?.roles[0];
  const icon = path => `<span class="guide-row-icon"><img class="guide-icon" src="${escape(assetUrl(path))}" alt="" loading="lazy"></span>`;
  const gearName = gear?.name || catalog?.label;
  const combined = job && gearName;
  const category = combined ? '직업 + ' + catalog.label : gear ? catalog.label : job ? '직업' : '';
  const art = [
    job ? icon(job.weaponImage || job.image || '/assets/sword.png') : '',
    gear ? icon(equipmentImage(gear, catalog)) : '',
  ].filter(Boolean);
  const images = art.length === 2
    ? `<span class="guide-combo-art">${art.join('<span class="guide-combo-plus" aria-hidden="true">+</span>')}</span>`
    : art[0] || icon('/assets/pack-book-written.png');
  const name = `<span class="guide-job">
    ${job ? catalogName(job.name, job, 'guide-job-name') : ''}
    ${combined ? '<span class="guide-job-plus">+</span>' : ''}
    ${gearName ? catalogName(gearName, gear, 'guide-equipment-name') : ''}
    ${!job && !gearName ? '공통 공략' : ''}
  </span>`;
  return { images, name, category, tone: tone ? roleClass(tone) : 'guide-common', gearName };
}

function guideRow(guide, showCategory) {
  const build = guideBuild(guide);
  const date = dateLabel(guide.createdAt);
  const visibility = guide.localDraft ? '내 브라우저' : '';
  return `<a class="guide-row ${build.tone}" href="#/guides/${idPath(guide.id)}">
    <span class="guide-art">${build.images}</span>
    <span class="guide-summary">
      ${showCategory && build.category ? `<span class="guide-category">${escape(build.category)}</span>` : ''}
      ${build.name}
      <strong>${escape(guide.title)}</strong>
      <small class="guide-meta">
        <span>${escape(guide.author)}</span>${date ? `<time datetime="${escape(guide.createdAt)}">${escape(date)}</time>` : ''}
        ${visibility ? `<span>${visibility}</span>` : ''}
      </small>
    </span>${icon('right')}
  </a>`;
}

function guideList(guides, { showCategory = false } = {}) {
  if (!guides.length) return empty('등록된 공략이 없습니다.', '연습하면서 익힌 팁을 첫 공략으로 남겨 보세요.');
  return `<div class="guide-list">${guides.map(guide => guideRow(guide, showCategory)).join('')}</div>`;
}

function homeSearchEntries() {
  return [
    ...gameData.classes.map(job => ({
      title: job.name, label: '직업 공략', path: classGuidePath(job.id), image: artworkSource(job), item: job,
      aliases: [`${job.name} 공략`, ...(job.aliases || [])],
    })),
    ...Object.entries(equipmentCatalogs).flatMap(([id, catalog]) =>
      (equipmentData.get(id)?.weapons || []).map(gear => ({
        title: gear.name, label: catalog.label, path: catalog.route + '/' + idPath(gear.id),
        image: equipmentImage(gear, catalog), aliases: gear.aliases, item: gear,
      }))),
  ];
}

function indexSearchEntries(entries) {
  return entries.map(entry => ({ ...entry, terms: [entry.title, ...(entry.aliases || [])].map(normalizeCatalogQuery) }));
}

function rankSearchEntries(entries, query) {
  if (!query) return [];
  const rank = entry => entry.terms.includes(query) ? 0 : entry.terms.some(term => term.startsWith(query)) ? 1 : 2;
  return entries.filter(entry => entry.terms.some(term => term.includes(query)))
    .sort((first, second) => rank(first) - rank(second));
}

function bindHomeSearch(form, results) {
  const input = form.elements.q;
  const entries = indexSearchEntries(homeSearchEntries());

  function guideSearchPath() {
    return '#/guides?q=' + idPath(input.value.trim());
  }

  function draw() {
    results.hidden = !input.value.trim();
    if (results.hidden) {
      results.replaceChildren();
      return [];
    }
    const found = rankSearchEntries(entries, normalizeCatalogQuery(input.value));
    results.innerHTML = found.map(entry => `<a href="${entry.path}">
      <img src="${escape(assetUrl(entry.image))}" alt="" loading="lazy">
      <span><strong>${catalogName(entry.title, entry.item)}</strong><small>${entry.label}</small></span>${icon('right')}
    </a>`).join('') + `<a class="home-search-board" href="${guideSearchPath()}">${icon('search')} 공략 게시판에서 찾기 ${icon('right')}</a>`;
    return found;
  }

  input.addEventListener('input', draw);
  form.parentElement.addEventListener('keydown', event => {
    if (results.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      results.hidden = true;
      input.focus();
    } else if (event.key === 'ArrowDown' && event.target === input) {
      event.preventDefault();
      results.querySelector('a')?.focus();
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!input.value.trim()) {
      goToRoute(classGuidePath());
      return;
    }
    const found = draw();
    const exact = found.filter(entry => entry.terms.includes(normalizeCatalogQuery(input.value)));
    if (exact.length === 1 || found.length === 1) goToRoute((exact[0] || found[0]).path);
    else if (found.length) results.querySelector('a').focus();
    else goToRoute(guideSearchPath());
  });
}

function globalGuideEntries(guides) {
  return indexSearchEntries(guides.filter(guide => !guide.localDraft).map(guide => {
    const job = classById(guide.classId);
    const selection = guide.equipment;
    const gear = guideEquipment(selection?.catalog, selection?.id);
    const image = job ? artworkSource(job) : gear ? equipmentImage(gear, equipmentCatalogs[selection.catalog]) : '/assets/pack-book-written.png';
    return { title: guide.title, label: '등록된 공략', path: '#/guides/' + idPath(guide.id), image };
  }));
}

function bindGlobalSearch() {
  const trigger = document.querySelector('[data-global-search]');
  if (!trigger) return;
  const keyHint = trigger.querySelector('kbd');
  if (keyHint && /Mac/i.test(navigator.userAgentData?.platform || navigator.platform)) keyHint.textContent = '⌘K';

  const quickLinks = [
    { title: '홈', path: '#/', image: '/assets/beryndia-vale.webp', aliases: ['미니베르디아'] },
    ...homeLibrary.map(link => ({ ...link, image: '/assets/' + link.image })),
    { title: '스킬 연습장', path: practicePath(), image: '/assets/beryndia-training.webp', aliases: ['쿨타임 연습', '스킬 연계', '연습 타이머'] },
    { title: 'AI 대련', path: duelPath, image: '/assets/beryndia-training.webp', aliases: ['1대1', '매칭', '결투'] },
    { title: '스킬 비교', path: comparePath(), image: '/assets/silver-sword.png', aliases: ['직업 비교', '장비 비교', '쿨타임 비교'] },
    { title: '공략 작성', path: '#/guides/new', image: '/assets/pack-book-written.png' },
  ].map(link => ({ ...link, label: '바로가기' }));
  const entries = indexSearchEntries([
    ...homeSearchEntries(),
    ...gameData.classes.map(job => ({
      title: job.name, label: '직업 도감', path: '#/classes/' + idPath(job.id), image: artworkSource(job), item: job,
      aliases: [`${job.name} 스킬`, `${job.name} 도감`, ...(job.aliases || [])],
    })),
    ...quickLinks,
    ...Object.entries(equipmentCatalogs).map(([id, catalog]) => {
      const featured = guideEquipment(id, catalog.featured);
      return { title: catalog.label + ' 도감', label: '바로가기', path: catalog.route,
        image: featured ? equipmentImage(featured, catalog) : '/assets/pack-sword-gold.png' };
    }),
    ...gameData.rules.map(rule => ({
      title: rule.title, label: '룰북', path: ruleChapterPath(rule.id), image: ruleChapterArtwork(rule),
    })),
  ]);
  let guideEntries = globalGuideEntries(mergeGuides([]));
  let guideRefreshPending = false;

  const dialog = document.createElement('dialog');
  dialog.className = 'global-search';
  dialog.setAttribute('aria-labelledby', 'global-search-title');
  dialog.innerHTML = `<div class="global-search-head">
    <h2 id="global-search-title">통합 검색</h2>
    <button type="button" class="global-search-close">닫기</button>
  </div>
  <label class="directory-search global-search-field">${icon('search')}
    <input type="search" aria-label="통합 검색어" placeholder="직업, 장비, 공략 검색" aria-controls="global-search-results" autocomplete="off" autofocus>
  </label>
  <p class="global-search-status" role="status"></p>
  <nav class="global-search-results" id="global-search-results" aria-label="검색 결과"></nav>`;
  const input = dialog.querySelector('input');
  const results = dialog.querySelector('.global-search-results');
  const status = dialog.querySelector('[role="status"]');

  function draw() {
    const query = normalizeCatalogQuery(input.value);
    const found = query ? rankSearchEntries([...entries, ...guideEntries], query) : quickLinks;
    const shown = found.slice(0, 24);
    results.innerHTML = shown.map(entry => `<a class="global-search-result" href="${escape(entry.path)}">
      <img class="global-search-art" src="${escape(assetUrl(entry.image))}" alt="" loading="lazy">
      <span><strong>${catalogName(entry.title, entry.item)}</strong><small>${escape(entry.label)}</small></span>${icon('right')}
    </a>`).join('');
    results.scrollTop = 0;
    const count = found.length ? `검색 결과 ${found.length}개` : '일치하는 결과가 없습니다.';
    status.textContent = query ? count + (shown.length < found.length ? ` · 상위 ${shown.length}개 표시` : '') : '빠른 이동';
  }

  function open() {
    if (dialog.open) {
      input.focus();
      return;
    }
    input.value = '';
    draw();
    dialog.showModal();
    if (localSite || guideRefreshPending) return;
    guideRefreshPending = true;
    fetchGuides().then(guides => {
      guideEntries = globalGuideEntries(guides);
      if (dialog.open && !results.contains(document.activeElement)) draw();
    }).catch(() => {}).finally(() => { guideRefreshPending = false; });
  }

  input.addEventListener('input', draw);
  dialog.querySelector('.global-search-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target === dialog || (event.target.closest('.global-search-result') && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey)) {
      dialog.close();
    }
  });
  dialog.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.close();
      return;
    }
    if (event.key === 'Enter' && event.target === input) {
      event.preventDefault();
      results.querySelector('a')?.click();
    }
    const direction = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!direction || (event.target !== input && !results.contains(event.target))) return;
    const links = [...results.querySelectorAll('a')];
    if (!links.length) return;
    event.preventDefault();
    const current = links.indexOf(event.target);
    const next = current < 0 ? (direction > 0 ? links[0] : links.at(-1)) : links[current + direction];
    (next || input).focus();
  });
  document.body.append(dialog);
  trigger.addEventListener('click', open);
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.shiftKey || event.altKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
    if (!dialog.open && document.querySelector('dialog[open]')) return;
    event.preventDefault();
    open();
  });
}

function homePage(sequence) {
  const featured = featuredClassIds.map(classById).filter(Boolean);
  const guides = mergeGuides([]);
  main.innerHTML = `
    <div class="home-page">
      <div class="home-launch">
        <section class="hero" aria-labelledby="hero-title">
          <img class="home-hero-image" src="${escape(assetUrl('/assets/beryndia-vale.webp'))}" alt="" width="1500" height="1000" fetchpriority="high">
          <div class="hero-content">
            <div class="season">시즌 5 연습 가이드</div>
            <h1 id="hero-title">미니<span>베르디아</span></h1>
            <form class="hero-search" role="search" aria-label="직업과 장비 검색">
              ${icon('search')}
              <input id="hero-search" name="q" type="search" autocomplete="off" aria-label="직업·장비 검색" placeholder="직업·장비 이름 찾기" aria-controls="home-search-results">
              <button class="button button-accent" type="submit">검색</button>
            </form>
            <nav id="home-search-results" class="home-search-results" aria-label="빠른 검색 결과" hidden></nav>
            <div class="hero-links">
              <button type="button" class="button button-outline home-class-picker" aria-haspopup="dialog">${icon('sword')} 직업 고르기</button>
              ${practiceAction()}
              <a class="button button-outline practice-action" href="${duelPath}">${icon('sword')} AI 대련</a>
            </div>
          </div>
        </section>
        <nav class="home-library" aria-labelledby="home-library-title">
          <h2 id="home-library-title">바로가기</h2>
          <div class="home-library-grid">
            ${homeLibrary.map(item => `<a class="home-library-card${item.scene ? ' home-library-scene' : ''}" href="${item.path}">
              <img src="${escape(assetUrl('/assets/' + item.image))}" alt="">
              <span><strong>${item.title}</strong><small>${item.description}</small></span>${icon('right')}
            </a>`).join('')}
          </div>
        </nav>
      </div>
      <div class="home-grid">
        <section class="class-section" aria-labelledby="home-classes-title">
          <div class="home-section-head">
            <h2 id="home-classes-title">직업별 공략</h2>
            <a class="section-link" href="#/class-guides">전체 직업 ${icon('right')}</a>
          </div>
          <div class="featured-cards class-guide-cards">${featured.map(item => classCard(item, 'guides')).join('')}</div>
        </section>
        <section class="home-guides" aria-labelledby="home-guides-title">
          <div class="home-section-head">
            <h2 id="home-guides-title">최근 공략</h2>
            <a class="section-link" href="#/guides">공략 게시판 ${icon('right')}</a>
          </div>
          <div class="home-guide-results">${guideList(guides.slice(0, 3))}</div>
        </section>
      </div>
      <nav class="home-rule-links" aria-label="룰북 바로가기">
        ${practicePaths.map(path => `<a href="#/rules?chapter=${idPath(path.chapter)}">${path.title} ${icon('right')}</a>`).join('')}
      </nav>
      <section class="server-panel" aria-labelledby="server-panel-title">
        <div>
          <h2 id="server-panel-title">서버 접속</h2>
          <div class="server-address">
            <input aria-label="서버 주소" value="${serverAddress}" readonly>
            <button type="button" class="button button-outline server-copy">${icon('copy')} 주소 복사</button>
          </div>
          <p class="server-copy-status" role="status"></p>
        </div>
        <div class="server-downloads">
          ${serverDownloads.map(item => `<a class="button button-outline" href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">${icon('download')} ${item.label}</a>`).join('')}
        </div>
      </section>
    </div>`;
  bindHomeSearch(main.querySelector('.hero-search'), main.querySelector('.home-search-results'));
  main.querySelector('.home-class-picker').addEventListener('click', () => openGuidePicker({
    selected: {},
    emptyLabel: '전체 직업 공략',
    choose({ id }) { goToRoute(classGuidePath(id)); },
  }));
  main.querySelector('.server-copy').addEventListener('click', async () => {
    const input = main.querySelector('.server-address input');
    const status = main.querySelector('.server-copy-status');
    try {
      await navigator.clipboard.writeText(serverAddress);
      status.textContent = '서버 주소를 복사했어요.';
    } catch {
      input.focus();
      input.select();
      status.textContent = '선택된 주소를 복사해 주세요.';
    }
  });
  fetchGuides().then(items => {
    if (sequence === pageSequence) main.querySelector('.home-guide-results').innerHTML = guideList(items.slice(0, 3));
  }).catch(() => {});
}

function classesPage(query, { guides = false } = {}) {
  const roleOptions = ['전체', ...Object.keys(roles)];
  const requestedRole = query.get('role');
  const currentRole = ({ 근접: '근거리', 유틸: '군중 제어' })[requestedRole] || requestedRole;
  let selected = roleOptions.includes(currentRole) ? currentRole : '전체';
  const route = guides ? classGuidePath() : '#/classes';
  const searchLabel = guides ? '공략 직업 검색' : '직업 또는 스킬 검색';
  main.innerHTML = `<section class="page catalog-page">
    ${titleBlock(guides ? '직업 공략' : '직업 도감', guides
      ? '직업별 스킬 연계, 스탯 배분, 실전 팁을 확인하세요.'
      : '직업별 스킬 효과와 해금 레벨을 확인하세요.', guides ? '' : compareAction())}
    <div class="catalog-controls">
      <label class="directory-search">${icon('search')}
        <input id="directory-search" type="search" aria-label="${searchLabel}" placeholder="${guides ? '직업 이름 검색' : searchLabel}" value="${escape(query.get('q'))}">
      </label>
      <div class="filters" role="group" aria-label="직업 유형">
        ${roleOptions.map(role => `<button type="button" class="filter catalog-role ${roleClass(role)}" data-role="${role}">
          <img src="${escape(assetUrl('/assets/' + roleFilterImages[role] + '.png'))}" alt="">
          ${role}
        </button>`).join('')}
      </div>
    </div>
    <div class="catalog-result-bar">
      <p class="result-count" aria-live="polite"></p>
      <button type="button" class="button button-outline catalog-reset" hidden>필터 초기화</button>
    </div>
    <div class="${guides ? 'class-guide-results' : 'class-results'}"></div>
  </section>`;
  const input = main.querySelector('input');
  const filters = [...main.querySelectorAll('[data-role]')];
  const results = main.querySelector(guides ? '.class-guide-results' : '.class-results');
  const count = main.querySelector('.result-count');
  const reset = main.querySelector('.catalog-reset');
  function update() {
    const keyword = normalizeCatalogQuery(input.value);
    const term = ({ 근접: '근거리', cc: '군중제어', cc기: '군중제어' })[keyword] || keyword;
    const matches = gameData.classes.filter(item => {
      if (selected !== '전체' && !item.roles.includes(selected)) return false;
      const searchable = guides ? [item.name] : [item.name, ...item.roles, item.description, ...item.skills.map(skill => skill.name)];
      return searchable.some(value => normalizeCatalogQuery(value).includes(term));
    });
    for (const filter of filters) {
      const active = filter.dataset.role === selected;
      filter.classList.toggle('active', active);
      filter.setAttribute('aria-pressed', String(active));
    }
    count.textContent = matches.length + '개 직업';
    reset.hidden = !keyword && selected === '전체';
    results.innerHTML = matches.length
      ? `<div class="class-grid${guides ? ' class-guide-cards' : ''}">${matches.map(item => classCard(item, guides ? 'guides' : undefined)).join('')}</div>`
      : empty('검색 결과가 없습니다.', '검색어나 역할을 바꿔 보세요.');
  }
  function saveFilters() {
    const next = new URLSearchParams();
    if (input.value.trim()) next.set('q', input.value.trim());
    if (selected !== '전체') next.set('role', selected);
    replaceRoute(route + (next.size ? '?' + next.toString() : ''));
    update();
  }
  filters.forEach(filter => filter.addEventListener('click', () => {
    selected = filter.dataset.role;
    saveFilters();
  }));
  input.addEventListener('input', saveFilters);
  reset.addEventListener('click', () => {
    input.value = '';
    selected = '전체';
    saveFilters();
    input.focus();
  });
  update();
}

const skillInputs = new Map([
  ['좌클릭', { label: '좌클릭', mouse: 'left' }],
  ['우클릭', { label: '우클릭', mouse: 'right' }],
  ['웅크리기 두 번', { label: '쉬쉬', shift: 'Shift ×2' }],
  ['웅크리기 + 좌클릭', { label: '쉬좌', mouse: 'left', shift: 'Shift' }],
  ['웅크리기 + 우클릭', { label: '쉬우', mouse: 'right', shift: 'Shift' }],
]);
const inputOrder = [...skillInputs.keys()];

const combatTerms = new RegExp([
  /(?<defense>받는 피해|피해를 막는|치명 피해를 취소|상태 이상 해제|무적|보호막|저항|은신|정화|반사)/.source,
  /(?<damage>(?:범위|추가|마법|지진) 피해|(?:범위|연속) 공격|피해량|출혈|[대데]미지|피해(?=를 (?:주|줍|준|줄|가|반복)|가 발생|와 (?:기절|둔화)))/.source,
  /(?<healing>회복|치유|흡혈)/.source,
  /(?<control>기절|둔화|감속|침묵|실명|구속|속박|빙결|저주|끌어(?:당|모)[가-힣]+|밀어(?:내|낸|냅)[가-힣]*|띄[가-힣]+)/.source,
  /(?<mobility>순간이동|돌진|도약|신속|비행)/.source,
  /(?<value>\d+(?:\.\d+)?(?:블록|초|%|회|타|중첩|레벨))/.source,
].join('|'), 'g');

function combatText(text) {
  const description = String(text ?? '');
  let markup = '';
  let offset = 0;
  for (const match of description.matchAll(combatTerms)) {
    const effect = Object.keys(match.groups).find(kind => match.groups[kind] !== undefined);
    markup += escape(description.slice(offset, match.index));
    markup += `<strong class="combat-${effect}">${escape(match[0])}</strong>`;
    offset = match.index + match[0].length;
  }
  return markup + escape(description.slice(offset));
}

function skillAction(input) {
  const spec = skillInputs.get(input);
  const hint = spec?.shift ? `<kbd>${spec.shift}</kbd>` : '';
  const symbol = spec?.mouse ? icon('mouse-' + spec.mouse) : '';
  return `<div class="skill-action skill-action-${spec?.mouse || 'shift'}" title="${escape(input)}">
    <span class="skill-action-keys" aria-hidden="true">${hint}${symbol}</span>
    <strong>${escape(spec?.label || input)}</strong>
    ${spec?.shift ? `<span class="skill-sr-only"> ${escape(input)}</span>` : ''}
  </div>`;
}

function skillRow(skill, id) {
  const passive = skill.kind === 'passive';
  const input = passive ? '' : skill.input || skill.trigger;
  const cooldown = skill.cooldown;
  const variants = skill.variants || [];
  return `<article class="skill${input ? ' skill-with-action' : ''}${passive ? ' skill-passive' : ''}"${id ? ` id="${id}" tabindex="-1" aria-labelledby="${id}-title"` : ''}>
    ${input ? skillAction(input) : ''}
    <div class="skill-heading">
      <h3${id ? ` id="${id}-title"` : ''}>${escape(skill.name)}</h3>${skill.level ? `<span class="chip chip-level">Lv. ${escape(skill.level)}</span>` : ''}
    </div>
    ${cooldown != null ? `<div class="skill-cooldown" role="group" aria-label="쿨타임">
      <span class="cooldown-label" aria-hidden="true">쿨타임</span>
      <strong>${escape(cooldown)}${typeof cooldown === 'number' ? '<span class="cooldown-unit">초</span>' : ''}</strong>
    </div>` : ''}
    <div class="skill-details">
      <p class="combat-text">${combatText(skill.description)}</p>
      ${variants.length ? `<dl class="skill-variants">
        ${variants.map(({ label, description }) => `<div>
          <dt>${escape(label)}</dt>
          <dd class="combat-text">${combatText(description)}</dd>
        </div>`).join('')}
      </dl>` : ''}
      ${skill.condition ? `<dl class="skill-condition">
        <dt>발동 조건</dt><dd>${escape(skill.condition)}</dd>
      </dl>` : ''}
    </div>
  </article>`;
}

function skillSection(title, skills, { showControls = false, passive = false, group } = {}) {
  if (!skills.length) return '';
  return `<section class="content-block skill-section${passive ? ' passive-spotlight' : ''}">
    <h2>${passive ? icon('spark') : ''}${title}</h2>
    ${showControls ? '<div class="skill-columns" aria-hidden="true"><span>조작</span><span>스킬 효과</span><span>쿨타임</span></div>' : ''}
    <div class="skill-list">${skills.map((skill, index) => skillRow(skill, group && `codex-${group}-${index}`)).join('')}</div>
  </section>`;
}

function codexSkillSections(title, skills, common = []) {
  const passive = skills.filter(skill => skill.kind === 'passive');
  const active = skills.filter(skill => skill.kind !== 'passive');
  const actions = active.map(skill => {
    const input = skill.input || skill.trigger;
    const spec = skillInputs.get(input);
    return { label: spec?.label || input || skill.name, kind: spec?.mouse || 'shift', name: skill.name };
  });
  const shortcuts = [
    ...(passive.length ? [{ id: 'codex-passive-0', label: '패시브', kind: 'passive' }] : []),
    ...actions.map((action, index) => ({ ...action, id: `codex-active-${index}` })),
    ...(common.length ? [{ id: 'codex-common-0', label: '공통 스킬', kind: 'common' }] : []),
  ];
  return {
    jump: shortcuts.length ? `<nav class="skill-jump" aria-label="스킬 바로가기">
      <span class="skill-jump-label" aria-hidden="true">스킬 바로가기</span>
      ${shortcuts.map(({ id, label, name, kind }) => `<button type="button" class="skill-jump-button skill-jump-${kind}" aria-controls="${id}"${name && name !== label ? ` aria-label="${escape(label + ' · ' + name)}"` : ''}>
        ${kind === 'passive' ? icon('spark') : ''}<span>${escape(label)}</span>
        ${actions.filter(action => action.label === label).length > 1 ? `<small>${escape(name)}</small>` : ''}
      </button>`).join('')}
    </nav>` : '',
    passive: skillSection('패시브 스킬', passive, { passive: true, group: 'passive' }),
    active: skillSection(title, active, { showControls: true, group: 'active' }),
    common: skillSection('공통 스킬', common, { group: 'common' }),
  };
}

function classShareMessage(item) {
  const skills = item.skills.map(skill => {
    const input = skill.input || skill.trigger;
    const control = skill.kind === 'passive' ? '패시브' : skillInputs.get(input)?.label || input;
    const level = skill.level ? 'Lv. ' + skill.level : '';
    const cooldown = skill.cooldown == null ? '' : '쿨타임 ' + skill.cooldown + (typeof skill.cooldown === 'number' ? '초' : '');
    const header = [control, skill.name, level, cooldown].filter(Boolean).join(' · ');
    return [
      '• ' + header,
      skill.condition && '  발동 조건: ' + skill.condition,
      '  ' + skill.description,
      ...(skill.variants || []).map(({ label, description }) => '  ' + label + ' · ' + description),
    ].filter(Boolean).join('\n');
  });
  return [
    item.name + ' | 미니베르디아 직업 도감',
    item.roles.join(' · '),
    item.description,
    '',
    '[직업 스킬]',
    ...skills,
    ...(item.notes ? ['', item.notes] : []),
  ].join('\n');
}

function codexTrail(route, backLabel, pickerLabel) {
  return `<div class="codex-trail">
    ${backLink(route, backLabel)}
    <button type="button" class="button button-outline" data-codex-picker aria-haspopup="dialog">
      ${icon('search')} ${pickerLabel}
    </button>
  </div>`;
}

function bindCodexPicker(selected) {
  const catalogs = selected.catalog ? guideCatalogs() : undefined;
  main.querySelector('[data-codex-picker]').addEventListener('click', () => openGuidePicker({
    selected,
    catalogs,
    emptyLabel: catalogs ? '장비 목록 보기' : '직업 목록 보기',
    choose({ id, catalog }) {
      const route = catalogs ? equipmentCatalogs[catalog || selected.catalog].route : '#/classes';
      goToRoute(route + (id ? '/' + idPath(id) : ''));
    },
  }));
}

function presentCodex(item) {
  const page = main.querySelector('.codex-detail');
  if (hexColor.test(item.nameColor)) {
    atmosphere?.style.setProperty('--scene-tone', item.nameColor);
    page.style.setProperty('--scene-tone', item.nameColor);
  }
  page.querySelector('.skill-jump')?.addEventListener('click', event => {
    const id = event.target.closest('[aria-controls]')?.getAttribute('aria-controls');
    const skill = id && document.getElementById(id);
    if (!skill) return;
    skill.focus({ preventScroll: true });
    skill.scrollIntoView({ block: 'start', behavior: reduceMotion.matches ? 'instant' : 'smooth' });
  });
  if (reduceMotion.matches || !('IntersectionObserver' in window)) return;

  skillObserver = new IntersectionObserver((entries, observer) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      target.classList.add('skill-entered');
      observer.unobserve(target);
    }
  }, { threshold: 0.14 });
  page.querySelectorAll('.skill').forEach(skill => skillObserver.observe(skill));
}

function classPage(classId) {
  const item = classById(classId);
  if (!item) return notFound();
  const skills = codexSkillSections('직업 스킬', item.skills, gameData.commonSkills);
  document.title = item.name + ' | 미니베르디아 직업 도감';
  main.innerHTML = `<section class="page codex-detail">
    ${codexTrail('#/classes', '직업 도감으로', '다른 직업 보기')}
    <div class="page-heading detail-heading ${roleClass(item.roles[0])}">
      ${artwork(item)}
      <div class="detail-title">${roleLabels(item)}<h1>${catalogName(item.name, item)}</h1></div>
      <div class="detail-description">
        <p class="combat-text">${combatText(item.description)}</p>
        ${item.weaponImage ? '' : '<p class="weapon-note">무기 모델 이미지 준비 중</p>'}</div>
    </div>
    ${skills.jump}
    ${skills.passive}
    <div class="class-guide-actions">
      ${guideAction(item.id)}
      <a class="button button-outline" href="${classGuidePath(item.id)}">이 직업의 공략 보기 ${icon('right')}</a>
      ${practiceAction({ catalog: 'classes', id: item.id })}
      ${compareAction({ catalog: 'classes', id: item.id })}
      ${shareControls()}
    </div>
    ${item.notes ? `<p class="skill-note"><strong>조작 안내</strong> ${escape(item.notes)}</p>` : ''}
    ${skills.active}
    ${skills.common}
  </section>`;
  presentCodex(item);
  bindCodexPicker({ id: item.id });
  bindLibraryPage({ path: '#/classes/' + idPath(item.id), title: item.name, label: '직업 도감', image: artworkSource(item) });
  bindShareControls('/classes/' + idPath(item.id), classShareMessage(item));
}

function equipmentImage(weapon, catalog) {
  return weapon.image === null ? '/assets/pack-sword-gold.png' : weapon.image || '/assets/' + catalog.asset + weapon.id + '.webp';
}

function equipmentArtwork(weapon, catalog) {
  return artwork({ ...weapon, weaponImage: equipmentImage(weapon, catalog) });
}

function weaponCard(weapon, catalog) {
  const hasPassive = equipmentSkillSet(weapon.skills).some(skill => skill.kind === 'passive');
  return `<a class="class-card ${roleClass(weapon.roles[0])}" href="${catalog.route}/${idPath(weapon.id)}" data-codex-transition>
    ${equipmentArtwork(weapon, catalog)}
    <div class="card-body">
      <div class="weapon-card-meta">
        <span class="weapon-category">${escape(weapon.category)}</span>
        ${hasPassive ? `<span class="passive-tag">${icon('spark')}패시브</span>` : ''}
      </div>
      <div class="card-title"><h3>${catalogName(weapon.name, weapon)}</h3>${icon('right')}</div>
      ${roleLabels(weapon)}
      <p>${escape(weapon.description)}</p>
    </div>
  </a>`;
}

function equipmentNavigation(current) {
  return `<nav class="catalog-navigation" aria-label="장비 도감 분류">
    ${Object.entries(equipmentCatalogs).map(([id, catalog]) => {
      const sample = guideEquipment(id, catalog.featured);
      const count = equipmentData.get(id)?.weapons.length;
      const source = sample ? equipmentImage(sample, catalog) : '/assets/pack-sword-gold.png';
      return `<a href="${catalog.route}" class="catalog-category ${roleClass(sample?.roles[0])}"${catalog === current ? ' aria-current="page"' : ''}>
        <img src="${escape(assetUrl(source))}" alt="">
        <span>${catalog.label}${count != null ? `<small>${count}종</small>` : ''}</span>
        ${icon('right')}
      </a>`;
    }).join('')}
  </nav>`;
}

function weaponsIndex({ weapons, note }, query, catalog) {
  const categories = [...new Set(weapons.map(weapon => weapon.category))];
  const availableRoles = [...new Set(weapons.flatMap(weapon => weapon.roles))];
  const options = values => ['전체', ...values].map(value => `<option>${escape(value)}</option>`).join('');
  main.innerHTML = `<section class="page catalog-page">
    ${titleBlock(catalog.label + ' 도감', '스킬 효과, 발동 방식과 재사용 시간을 확인하세요.',
      `<div class="page-heading-actions">${compareAction()}<a class="button button-outline" href="${ruleChapterPath(catalog.rule || 'advanced-paths')}">획득 방법</a></div>`)}
    ${equipmentNavigation(catalog)}
    ${note ? `<p class="equipment-note">${escape(note)}</p>` : ''}
    <div class="catalog-controls equipment-controls">
      <label class="directory-search">${icon('search')}<input type="search" placeholder="${catalog.label} 또는 스킬 이름 검색" aria-label="${catalog.label} 검색" value="${escape(query.get('q'))}"></label>
      <label class="guide-class-filter">무기 유형 <select aria-label="무기 유형">${options(categories)}</select></label>
      <label class="guide-class-filter">역할 <select aria-label="무기 역할">${options(availableRoles)}</select></label>
    </div>
    <div class="catalog-result-bar">
      <p class="result-count" aria-live="polite"></p>
      <button type="button" class="button button-outline catalog-reset" hidden>필터 초기화</button>
    </div>
    <div class="weapon-results"></div>
  </section>`;
  const input = main.querySelector('input');
  const [category, role] = main.querySelectorAll('select');
  const info = main.querySelector('.result-count');
  const results = main.querySelector('.weapon-results');
  const reset = main.querySelector('.catalog-reset');
  if (categories.includes(query.get('category'))) category.value = query.get('category');
  if (availableRoles.includes(query.get('role'))) role.value = query.get('role');

  function update() {
    const term = normalizeCatalogQuery(input.value);
    const matches = weapons.filter(weapon =>
      (category.value === '전체' || category.value === weapon.category) &&
      (role.value === '전체' || weapon.roles.includes(role.value)) &&
      [weapon.name, weapon.category, ...(weapon.aliases || []), ...weapon.roles, ...equipmentSkillSet(weapon.skills).map(skill => skill.name)]
        .some(value => normalizeCatalogQuery(value).includes(term)));
    info.textContent = matches.length + '개 무기';
    reset.hidden = !term && category.value === '전체' && role.value === '전체';
    results.innerHTML = matches.length
      ? `<div class="class-grid">${matches.map(weapon => weaponCard(weapon, catalog)).join('')}</div>`
      : empty('해당하는 장비가 없습니다.', '검색어나 필터를 바꿔 보세요.');
  }

  function saveFilters() {
    const params = new URLSearchParams();
    if (input.value.trim()) params.set('q', input.value.trim());
    if (category.value !== '전체') params.set('category', category.value);
    if (role.value !== '전체') params.set('role', role.value);
    replaceRoute(catalog.route + (params.size ? '?' + params : ''));
    update();
  }

  input.addEventListener('input', saveFilters);
  category.addEventListener('change', saveFilters);
  role.addEventListener('change', saveFilters);
  reset.addEventListener('click', () => {
    input.value = '';
    category.value = '전체';
    role.value = '전체';
    saveFilters();
    input.focus();
  });
  update();
}

function equipmentSkillSet(skills) {
  const order = skill => {
    const index = inputOrder.indexOf(skill.input);
    return index < 0 ? inputOrder.length : index;
  };
  return skills.filter(skill => skill.stage !== '고대' && skill.stage !== '기본')
    .sort((first, second) => order(first) - order(second));
}

function weaponDetail(weapon, catalog, section) {
  const equipment = { catalog: section, id: weapon.id };
  const skills = codexSkillSections('무기 스킬', equipmentSkillSet(weapon.skills));
  document.title = weapon.name + ' | 미니베르디아 장비 도감';
  main.innerHTML = `<section class="page codex-detail">
    ${codexTrail(catalog.route, catalog.label + ' 도감으로', '다른 장비 보기')}
    <div class="page-heading detail-heading ${roleClass(weapon.roles[0])}">
      ${equipmentArtwork(weapon, catalog)}
      <div class="detail-title">
        <span class="weapon-category">${escape(weapon.category)}</span>
        <h1>${catalogName(weapon.name, weapon)}</h1>${roleLabels(weapon)}
      </div>
      <div class="detail-description">
        <p class="combat-text">${combatText(weapon.description)}</p>
        ${weapon.aliases?.length ? `<p class="weapon-note">다른 표기 · ${escape(weapon.aliases.join(', '))}</p>` : ''}
      </div>
    </div>
    ${skills.jump}
    ${skills.passive}
    <div class="class-guide-actions guide-equipment-actions">
      ${guideAction('', equipment)}
      <a class="button button-outline" href="${equipmentGuidePath(equipment)}">이 장비 공략 보기 ${icon('right')}</a>
      ${practiceAction(equipment)}
      ${compareAction(equipment)}
      ${shareControls({ linkOnly: true })}
    </div>
    ${skills.active}
    ${weapon.note ? `<p class="info-line">${escape(weapon.note)}</p>` : ''}
  </section>`;
  presentCodex(weapon);
  bindCodexPicker(equipment);
  bindLibraryPage({ path: catalog.route + '/' + idPath(weapon.id), title: weapon.name, label: catalog.label, image: equipmentImage(weapon, catalog) });
  bindShareControls(catalog.route.slice(1) + '/' + idPath(weapon.id));
}

async function weaponsPage(section, id, query, sequence) {
  const catalog = equipmentCatalogs[section];
  if (!equipmentData.has(section)) {
    main.innerHTML = `<p class="loading" role="status">${catalog.label} 도감을 불러오는 중입니다.</p>`;
    try {
      equipmentData.set(section, await request('/' + section + '.json'));
    } catch {
      if (sequence === pageSequence) main.innerHTML = '<section class="page">' +
        empty(catalog.label + ' 도감을 불러오지 못했습니다.', '잠시 뒤 새로고침해 주세요.') + '</section>';
      return;
    }
  }
  if (sequence !== pageSequence) return;
  const data = equipmentData.get(section);
  if (!id) return weaponsIndex(data, query, catalog);
  const weapon = data.weapons.find(item => item.id === id);
  if (weapon) weaponDetail(weapon, catalog, section);
  else notFound();
}

async function localGuideList() {
  const { guides } = await request('/api/guides');
  return sharedGuides ? guides.map(guide => ({ ...guide, localDraft: true })) : guides;
}

function mergeGuides(local, shared = []) {
  const restored = gameData.publishedGuides || [];
  const publishedIds = new Set([...restored.map(guide => guide.id), ...shared.map(guide => guide.localId).filter(Boolean)]);
  const sharedIds = new Set(shared.map(guide => guide.localId).filter(Boolean));
  const registeredAt = guide => {
    const date = Date.parse(guide.createdAt);
    return Number.isFinite(date) ? date : Number.MIN_SAFE_INTEGER;
  };
  const guides = [
    ...shared,
    ...restored.filter(guide => !sharedIds.has(guide.id)),
    ...local.filter(guide => !publishedIds.has(guide.id)),
    ...(gameData.starterGuides || []),
  ];
  return guides.sort((first, second) => registeredAt(second) - registeredAt(first));
}

async function publishedGuideList() {
  const sources = [directGuides, sharedGuides].filter(Boolean);
  const outcomes = await Promise.allSettled(sources.map(source => source.list()));
  const available = outcomes.filter(result => result.status === 'fulfilled');
  if (sources.length && !available.length) throw outcomes[0].reason;
  return available.flatMap(result => result.value);
}

async function fetchGuides() {
  const [local, shared] = await Promise.allSettled([localGuideList(), publishedGuideList()]);
  return mergeGuides(local.value || [], shared.value);
}

async function guidesPage(query, sequence, job) {
  const current = job || classById(query.get('class'));
  const sections = [['all', '전체 공략'], ['class', '직업 공략'], ['equipment', '장비 공략'], ['common', '공통 공략']];
  const requestedCatalog = query.get('catalog');
  const initialCatalog = equipmentData.has(requestedCatalog) && !(current && requestedCatalog === 'weapons') ? requestedCatalog : '';
  const initialEquipment = guideEquipment(initialCatalog, query.get('equipment')) ? query.get('equipment') : '';
  const scope = !current && sections.some(([id]) => id === query.get('scope')) ? query.get('scope') : 'all';
  main.innerHTML = `<section class="page guide-board">
    ${job ? backLink(classGuidePath(), '모든 직업 공략') : ''}
    <div class="guide-board-head${job ? ' guide-board-head-class ' + roleClass(job.roles[0]) : ''}">
      ${job ? artwork(job) : ''}
      <div>
        <h1>${job ? catalogName(job.name, job) + ' 공략' : '공략 게시판'}</h1>
        <p>${job ? '이 직업의 스킬 연계와 스탯 배분을 살펴보세요.' : '스킬 연계와 스탯 배분, 실전 운영 팁을 찾아보세요.'}</p>
      </div>
      <span class="guide-board-write">${guideAction(current?.id)}</span>
    </div>
    <div class="guide-search-panel">
      ${!current ? `<nav class="guide-scopes" aria-label="공략 종류">
        ${sections.map(([id, label]) => `<button type="button" data-guide-scope="${id}" aria-pressed="${id === scope}">${label}</button>`).join('')}
      </nav>` : ''}
      <div class="guide-toolbar">
        <label class="directory-search">${icon('search')}<input type="search" id="guide-search" placeholder="제목, 직업, 장비 검색" aria-label="공략 검색" value="${escape(query.get('q'))}"></label>
        ${guidePickerTrigger('class')}
        ${guidePickerTrigger('equipment')}
        <button type="button" class="guide-clear" hidden>필터 초기화</button>
      </div>
    </div>
    <div class="guide-board-status info-line" aria-live="polite"></div>
    ${sharedGuides ? `<p class="info-line">공개 공략은 누구나 볼 수 있습니다. 내 브라우저에 저장된 글은 열어서 공개할 수 있어요.
      <a class="section-link" href="${publicGuideIssues}" target="_blank" rel="noopener noreferrer">GitHub 공개 게시판</a>
    </p>` : ''}
    ${localSite ? '<p class="info-line guide-backup" hidden><button type="button" class="button button-outline guide-backup-button">내 공략 모두 백업</button><span class="guide-backup-status" role="status"></span></p>' : ''}
    <div class="guide-results" role="region" aria-label="공략 목록"></div>
  </section>`;
  const input = main.querySelector('input');
  const info = main.querySelector('.guide-board-status');
  const clear = main.querySelector('.guide-clear');
  const results = main.querySelector('.guide-results');
  const boardPath = job ? classGuidePath(job.id) : '#/guides';
  const [classPicker, equipmentPicker] = main.querySelectorAll('[data-guide-picker]');
  const write = main.querySelector('.guide-board-write a');
  let selectedGear;

  function setEquipment({ catalog = '', id = '' } = {}) {
    selectedGear = { catalog, id };
    const item = guideEquipment(catalog, id);
    const type = equipmentCatalogs[catalog];
    updateGuidePicker(equipmentPicker, '장비', item?.name || type?.label || '전체 장비', item && equipmentImage(item, type), item);
  }
  updateGuidePicker(classPicker, '직업', current?.name || '전체 직업', current && artworkSource(current), current);
  setEquipment({ catalog: initialCatalog, id: initialEquipment });
  let selectedScope = scope;
  let mine = mergeGuides([]);
  let loadFailed = false;

  function update() {
    const term = input.value.trim().toLocaleLowerCase('ko');
    const { catalog, id } = selectedGear;
    write.href = appHref(guideFormPath(current?.id, id ? selectedGear : undefined));
    const filtered = mine.filter(guide => {
      if (current && guide.classId !== current.id) return false;
      if ((selectedScope === 'class' && !guide.classId) || (selectedScope === 'common' && (guide.classId || guide.equipment))) return false;
      if (selectedScope === 'equipment' && !guide.equipment) return false;
      if ((catalog && guide.equipment?.catalog !== catalog) || (id && guide.equipment?.id !== id)) return false;
      return [guide.title, guide.author, classById(guide.classId)?.name || '공통',
        guideEquipment(guide.equipment?.catalog, guide.equipment?.id)?.name || '']
        .some(value => value.toLocaleLowerCase('ko').includes(term));
    });
    info.textContent = (current ? current.name + ' · ' : '') + filtered.length + '개 공략 · 최신순' +
      (loadFailed ? ' · 사용자 공략을 불러오지 못했습니다.' : '');
    clear.hidden = !(term || catalog || selectedScope !== 'all' || current && !job);
    const previousLink = results.contains(document.activeElement) && document.activeElement.closest('a[href]');
    const previousTop = previousLink && previousLink.getBoundingClientRect().top;
    results.innerHTML = filtered.length || !term ? guideList(filtered, { showCategory: true }) :
      empty('검색 결과가 없습니다.', '다른 검색어로 찾아보거나 필터를 초기화해 보세요.');
    if (previousLink) {
      const href = appHref(previousLink.getAttribute('href'));
      const nextLink = [...results.querySelectorAll('a[href]')].find(link => appHref(link.getAttribute('href')) === href);
      if (nextLink) {
        nextLink.focus({ preventScroll: true });
        window.scrollBy({ top: nextLink.getBoundingClientRect().top - previousTop, behavior: 'instant' });
      }
    }
  }

  function saveFilters() {
    const filters = new URLSearchParams();
    if (input.value.trim()) filters.set('q', input.value.trim());
    if (current && !job) filters.set('class', current.id);
    if (selectedScope !== 'all') filters.set('scope', selectedScope);
    addEquipmentFilters(filters);
    replaceRoute(boardPath + (filters.size ? '?' + filters : ''));
    update();
  }

  function addEquipmentFilters(filters) {
    if (!selectedGear.catalog) return;
    filters.set('catalog', selectedGear.catalog);
    if (selectedGear.id) filters.set('equipment', selectedGear.id);
  }

  const scopeButtons = [...main.querySelectorAll('[data-guide-scope]')];
  function setScope(scope) {
    selectedScope = scope;
    scopeButtons.forEach(option => option.setAttribute('aria-pressed', String(option.dataset.guideScope === scope)));
  }
  equipmentPicker.addEventListener('click', () => openGuidePicker({
    catalogs: guideCatalogs(Boolean(current)),
    selected: selectedGear,
    emptyLabel: '전체 장비',
    allowCategory: true,
    choose(selection) {
      setEquipment(selection);
      if (selection.catalog && (selectedScope === 'common' || (selectedScope === 'class' && selection.catalog === 'weapons'))) setScope('all');
      saveFilters();
    },
  }));
  classPicker.addEventListener('click', () => openGuidePicker({
    selected: { id: current?.id },
    emptyLabel: '전체 직업',
    choose({ id: next }) {
      if (next === (current?.id || '')) return;
      const filters = new URLSearchParams();
      if (next && !job) filters.set('class', next);
      if (input.value.trim()) filters.set('q', input.value.trim());
      if (!next || selectedGear.catalog !== 'weapons') addEquipmentFilters(filters);
      goToRoute((job ? classGuidePath(next) : boardPath) + (filters.size ? '?' + filters : ''));
    },
  }));
  scopeButtons.forEach(button => button.addEventListener('click', () => {
    setScope(button.dataset.guideScope);
    if (selectedScope === 'common' || (selectedScope === 'class' && selectedGear.catalog === 'weapons')) setEquipment();
    saveFilters();
  }));
  clear.addEventListener('click', () => {
    if (current && !job) {
      goToRoute('#/guides');
      return;
    }
    input.value = '';
    setScope('all');
    setEquipment();
    saveFilters();
    input.focus();
  });
  input.addEventListener('input', saveFilters);
  update();
  const remote = Promise.allSettled([publishedGuideList()]);
  const [local] = await Promise.allSettled([localGuideList()]);
  if (sequence !== pageSequence) return;
  const backup = main.querySelector('.guide-backup');
  if (backup && local.value?.length) {
    backup.hidden = false;
    backup.querySelector('button').addEventListener('click', () => {
      const guides = local.value.map(({ localDraft, ...guide }) => guide);
      const file = new Blob([JSON.stringify({ guides }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Beryndia-guide-backup.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      backup.querySelector('.guide-backup-status').textContent = '공략 ' + guides.length + '개를 백업했습니다.';
    });
  }
  mine = mergeGuides(local.value || []);
  loadFailed = local.status === 'rejected';
  update();
  const [shared] = await remote;
  if (sequence !== pageSequence) return;
  mine = mergeGuides(local.value || [], shared.value);
  loadFailed ||= shared.status === 'rejected';
  update();
}

async function guidePage(id, sequence) {
  let guide = [...(gameData.publishedGuides || []), ...(gameData.starterGuides || [])].find(item => item.id === id);
  const bundled = Boolean(guide);
  if (!guide) {
    main.innerHTML = '<p class="loading" role="status">공략을 불러오는 중입니다.</p>';
    try {
      if (id.startsWith('db-') && directGuides) guide = await directGuides.get(id);
      else {
        const guides = id.startsWith('github-') && sharedGuides ? await sharedGuides.list() : await localGuideList();
        guide = guides.find(item => item.id === id);
      }
    } catch {
      if (sequence === pageSequence) main.innerHTML = '<section class="page">' +
        backLink('#/guides', '공략 게시판으로') + empty('공략을 불러올 수 없습니다.', '잠시 뒤 다시 열어 보세요.') + '</section>';
      return;
    }
  }
  if (sequence !== pageSequence) return;
  if (!guide) return notFound();
  const job = classById(guide.classId);
  const catalog = equipmentCatalogs[guide.equipment?.catalog];
  const gear = guideEquipment(guide.equipment?.catalog, guide.equipment?.id);
  const shortcuts = [
    job && { item: job, catalog: 'classes', label: '직업', route: '#/classes', image: artworkSource(job) },
    gear && { item: gear, catalog: guide.equipment.catalog, label: catalog.label, route: catalog.route, image: equipmentImage(gear, catalog) },
  ].filter(Boolean);
  const training = shortcuts[0];
  const date = dateLabel(guide.createdAt);
  const draft = guide.localDraft ? sharedGuides.createDraft(guide) : undefined;
  const shareable = !guide.localDraft && (bundled || (!localSite && !directGuides && !sharedGuides));
  const guidePath = '/guides/' + idPath(guide.id);
  const stats = Object.entries(guideStats).filter(([key]) => Number.isSafeInteger(guide.stats?.[key]) && guide.stats[key] >= 0);
  const hasContext = shortcuts.length || stats.length;
  const paragraphs = escape(guide.body).replace(/\r\n?/g, '\n').replace(/\n(?:[ \t]*\n)+/g, '$&</p><p>');
  document.title = guide.title + ' | 미니베르디아 공략';
  main.innerHTML = `<article class="page page-narrow guide-reading${hasContext ? ' guide-reading-with-context' : ''}">
    ${gear ? backLink(equipmentGuidePath(guide.equipment), '장비 공략으로') : job ? backLink(classGuidePath(job.id), '직업 공략으로') : backLink('#/guides', '공략 게시판으로')}
    <header class="page-heading guide-reading-header">
      <div>
        <h1>${escape(guide.title)}</h1>
        ${guide.author || date ? `<p class="article-meta">${escape(guide.author)}${guide.author && date ? ' · ' : ''}${date ? `<time datetime="${escape(guide.createdAt)}">${escape(date)}</time>` : ''}</p>` : ''}
      </div>
      ${shareable ? shareControls({ linkOnly: true }) : bookmarkButton()}
    </header>
    ${guide.url ? `<p class="info-line"><a class="section-link" href="${escape(guide.url)}" target="_blank" rel="noopener noreferrer">공개 게시물 보기</a></p>` : ''}
    ${draft ? `<section class="panel guide-publish">
      <h2>다른 사람에게 공개하기</h2>
      <p>이 공략은 지금 이 브라우저에만 저장돼 있어요. GitHub에 로그인하고 작성 화면에서 <strong>Submit new issue</strong>를 누르면 다른 사람도 볼 수 있습니다.</p>
      ${draft.needsPaste ? `<label>공개용 본문 <textarea readonly>${escape(draft.body)}</textarea></label>
        <p>글이 길어 제목만 미리 채워집니다. 아래 본문을 복사해 GitHub의 본문 칸에 붙여넣어 주세요.</p>
        <button type="button" class="button button-outline copy-guide">본문 복사</button>` : ''}
      <a class="button button-accent" href="${escape(draft.url)}" target="_blank" rel="noopener noreferrer">공개로 등록</a>
      <p class="publish-feedback" role="status"></p>
    </section>` : ''}
    <div class="guide-reading-layout">
      ${hasContext ? `<aside class="guide-reading-context" aria-label="공략의 직업·장비 및 스탯">
        ${shortcuts.length ? `<section class="guide-reading-loadout">
          <div class="guide-reading-loadout-head">
            <h2>관련 도감</h2>
            <a class="section-link" href="${practicePath({ catalog: training.catalog, id: training.item.id })}">${escape(training.item.name)} 연습 ${icon('right')}</a>
          </div>
          <ul>${shortcuts.map(({ item, label, route, image }) => `<li>
            <a class="guide-reading-shortcut ${roleClass(item.roles[0])}" href="${appHref(route + '/' + idPath(item.id))}">
              <img src="${escape(assetUrl(image))}" alt="" width="42" height="42">
              <span><small>${label}</small>${catalogName(item.name, item, 'guide-reading-shortcut-name')}</span>
              ${icon('right')}
            </a>
          </li>`).join('')}</ul>
        </section>` : ''}
        ${stats.length ? `<section class="guide-reading-stats"><h2>스탯 배분</h2><dl class="stat-grid">
          ${stats.map(([key, label]) => `<div class="stat-${key}"><dt>${label}</dt><dd>${guide.stats[key].toLocaleString('ko-KR')}</dd></div>`).join('')}
        </dl></section>` : ''}
      </aside>` : ''}
      <div class="panel article-body guide-reading-body"><p>${paragraphs}</p></div>
    </div>
  </article>`;
  if (shareable) bindShareControls(guidePath);
  bindLibraryPage({
    path: '#' + guidePath,
    title: guide.title,
    label: draft || (localSite && !bundled) ? '내 공략' : '공개 공략',
    image: shortcuts[0]?.image || '/assets/pack-book-written.png',
  });
  main.querySelector('.copy-guide')?.addEventListener('click', async () => {
    const output = main.querySelector('.publish-feedback');
    try {
      await navigator.clipboard.writeText(draft.body);
      output.textContent = '공개용 본문을 복사했어요.';
    } catch {
      const text = main.querySelector('.guide-publish textarea');
      text.focus();
      text.select();
      output.textContent = '선택된 본문을 복사해 주세요.';
    }
  });
}

function newGuidePage(query) {
  const catalog = query.get('catalog');
  const preselected = guideEquipment(catalog, query.get('equipment'));
  const selected = preselected && catalog === 'weapons' ? undefined : classById(query.get('class'));
  const returnPath = selected ? classGuidePath(selected.id) : preselected ? equipmentGuidePath({ catalog, id: preselected.id }) : '#/guides';
  let classId = selected?.id || '';
  let equipment = preselected ? { catalog, id: preselected.id } : undefined;
  main.innerHTML = `<section class="page page-narrow">
    ${backLink(returnPath, selected ? '직업 공략으로' : preselected ? '장비 공략으로' : '공략 게시판으로')}
    ${titleBlock('공략 작성', '연습에서 익힌 스킬 사용법과 경기 운영 팁을 남겨보세요.')}
    <form class="panel guide-form">
      ${directGuides ? '<p class="offline-note">등록하면 누구나 볼 수 있습니다.</p>' :
        sharedGuides ? '<p class="offline-note">내용을 먼저 저장합니다. 다음 화면에서 GitHub로 공개 등록할 수 있어요.</p>' :
        localSite ? '<p class="offline-note">다운로드한 사이트의 공략은 이 브라우저에 저장됩니다.</p>' : ''}
      <label>제목<input name="title" maxlength="100" placeholder="공략 제목" required></label>
      <label>작성자<input name="author" maxlength="40" placeholder="닉네임" required></label>
      <fieldset class="guide-stat-inputs guide-build-selection">
        <legend>직업무기와 장비 <span>(선택)</span></legend>
        <div class="guide-build-fields">
          ${guidePickerTrigger('class')}
          ${guidePickerTrigger('equipment')}
        </div>
        <p class="guide-build-hint" aria-live="polite"></p>
        <div class="guide-build-preview" hidden></div>
      </fieldset>
      <fieldset class="guide-stat-inputs">
        <legend>스탯 배분 <span>(선택)</span></legend>
        <div class="stat-grid">
          ${Object.entries(guideStats).map(([key, label]) => `<label>${label}<input name="${key}" type="number" inputmode="numeric" min="0" step="1" placeholder="미입력"></label>`).join('')}
        </div>
      </fieldset>
      <label>공략 내용<textarea name="body" maxlength="6000" placeholder="스킬 콤보, 장비 선택, 연습 방법 등을 적어주세요." required></textarea></label>
      <p class="form-feedback" role="alert"></p>
      <div class="form-actions"><a href="${returnPath}" class="button button-outline">취소</a><button type="submit" class="button button-accent">${sharedGuides && !directGuides ? '저장하고 공개 준비' : '공략 등록'}</button></div>
    </form>
  </section>`;
  const form = main.querySelector('form');
  const [classPicker, equipmentPicker] = form.querySelectorAll('[data-guide-picker]');
  const preview = form.querySelector('.guide-build-preview');
  const hint = form.querySelector('.guide-build-hint');

  function updateBuild() {
    const mythic = equipment?.catalog === 'weapons';
    if (mythic) classId = '';
    classPicker.disabled = mythic;
    const job = classById(classId);
    const gear = guideEquipment(equipment?.catalog, equipment?.id);
    updateGuidePicker(classPicker, '직업무기', job?.name || '선택 안 함', job && artworkSource(job), job);
    updateGuidePicker(equipmentPicker, '장비', gear?.name || '장비 없음',
      gear && equipmentImage(gear, equipmentCatalogs[equipment.catalog]), gear);
    hint.textContent = mythic
      ? '신화 유물은 직업무기를 대체해요.'
      : '고대 유물 또는 균열 무기를 직업무기와 조합할 수 있어요.';
    const build = guideBuild({ classId, equipment });
    preview.hidden = !(classId || equipment);
    preview.className = 'guide-build-preview ' + build.tone;
    preview.innerHTML = preview.hidden ? '' : build.images + build.name;
  }

  classPicker.addEventListener('click', () => openGuidePicker({
    selected: { id: classId },
    emptyLabel: '선택 안 함',
    choose({ id }) {
      classId = id;
      updateBuild();
    },
  }));
  equipmentPicker.addEventListener('click', () => openGuidePicker({
    catalogs: guideCatalogs(),
    selected: equipment || {},
    emptyLabel: '장비 없음',
    choose(selection) {
      equipment = selection.id ? selection : undefined;
      updateBuild();
    },
  }));
  updateBuild();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const feedback = form.querySelector('.form-feedback');
    const button = form.querySelector('button[type="submit"]');
    if (!data.title.trim() || !data.author.trim() || !data.body.trim()) {
      feedback.textContent = '제목, 작성자, 공략 내용을 입력해 주세요.';
      return;
    }
    const stats = {};
    for (const [key, label] of Object.entries(guideStats)) {
      if (data[key] === '') continue;
      const value = form.elements[key].valueAsNumber;
      if (!Number.isSafeInteger(value) || value < 0) {
        feedback.textContent = label + '은(는) 0 이상의 정수로 입력해 주세요.';
        return;
      }
      stats[key] = value;
    }
    const payload = { title: data.title, author: data.author, body: data.body, classId };
    if (equipment) payload.equipment = equipment;
    if (Object.keys(stats).length) payload.stats = stats;
    feedback.textContent = '';
    button.disabled = true;
    try {
      const guide = directGuides ? await directGuides.create(payload) : (await request('/api/guides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })).guide;
      if (form.isConnected) goToRoute('#/guides/' + idPath(guide.id));
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

function patchTarget(route) {
  const [, section, encodedId] = route?.split('/') || [];
  if (!encodedId) return {};
  let id;
  try {
    id = decodeURIComponent(encodedId);
  } catch {
    return {};
  }
  if (section === 'classes') return { item: classById(id) };
  return { item: guideEquipment(section, id), catalog: equipmentCatalogs[section] };
}

const patchKinds = { buff: '상향', nerf: '하향', other: '기타 변경' };

function patchKind(change) {
  return Object.hasOwn(patchKinds, change.kind) ? change.kind : 'other';
}

function patchPath(id, kind) {
  return '#/patches' + (id ? '/' + idPath(id) : '') + (kind ? '?kind=' + kind : '');
}

function patchChangeText(text) {
  return escape(text).replace(
    /(증가|상향|넓어졌습니다)|(감소|하향|좁아졌습니다)|추가|\d+(?:\.\d+)?(?:%|초|블록)/g,
    (phrase, increase, decrease) => {
      const tone = increase ? 'increase' : decrease ? 'decrease' : 'value';
      return `<strong class="patch-emphasis-${tone}">${phrase}</strong>`;
    },
  );
}

function patchChangeItem(item) {
  if (typeof item === 'string') return `<li>${patchChangeText(item)}</li>`;
  return `<li>
    <span class="patch-metric">${escape(item.label)}</span>
    <span class="patch-values"><span class="patch-before">${escape(item.from)}</span> <span aria-label="에서">→</span> <strong class="patch-after">${escape(item.to)}</strong></span>
  </li>`;
}

function patchShareMessage(patch) {
  const sections = patch.sections.map(section => {
    const changes = section.changes.map(change => {
      const items = change.items.map(item => typeof item === 'string' ? item : `${item.label} ${item.from} → ${item.to}`);
      return [`• ${change.name} · ${patchKinds[patchKind(change)]}`, ...items.map(item => '  ' + item)].join('\n');
    });
    return ['[' + section.title + ']', ...changes].join('\n');
  });
  return [`베르디아 ${patch.version} 업데이트 (${patch.channel})`, ...sections].join('\n\n');
}

function patchChangeCard(change) {
  const { item, catalog } = patchTarget(change.route);
  const image = item ? (catalog ? equipmentArtwork(item, catalog) : artwork(item)) : '';
  return `<article class="panel patch-change">
    <header class="patch-change-head">
      <a class="patch-change-link" href="${escape(change.route)}">
        ${image}
        <h4>${catalogName(change.name, item)}</h4>${icon('right')}
      </a>
    </header>
    <ul>${change.items.map(patchChangeItem).join('')}</ul>
  </article>`;
}

function patchSection(section, kinds) {
  const groups = kinds.map(kind => {
    const changes = section.changes.filter(change => patchKind(change) === kind);
    if (!changes.length) return '';
    return `<div class="patch-group patch-${kind}">
      <h3 class="patch-group-heading">${patchKinds[kind]} <small>${changes.length}건</small></h3>
      <div class="patch-changes">${changes.map(patchChangeCard).join('')}</div>
    </div>`;
  }).join('');
  return groups ? `<section class="patch-section">
    <h2>${escape(section.title)}</h2>
    <div class="patch-groups">${groups}</div>
  </section>` : '';
}

async function patchPage(id, query, sequence) {
  if (!patchNotes) {
    main.innerHTML = '<p class="loading" role="status">패치노트를 불러오는 중입니다.</p>';
    try {
      ({ entries: patchNotes } = await request('/patch-notes.json'));
    } catch {
      if (sequence === pageSequence) main.innerHTML = '<section class="page">' +
        empty('패치노트를 불러오지 못했습니다.', '잠시 뒤 새로고침해 주세요.') + '</section>';
      return;
    }
  }
  if (sequence !== pageSequence) return;
  const patch = id ? patchNotes.find(item => item.id === id) : patchNotes[0];
  if (!patch) return notFound();
  document.title = patch.version + ' 패치노트 | 미니베르디아';
  const requestedKind = query.get('kind');
  const kind = requestedKind === 'buff' || requestedKind === 'nerf' ? requestedKind : '';
  const allChanges = patch.sections.flatMap(section => section.changes);
  const filters = [
    ['', '전체', allChanges.length],
    ['buff', patchKinds.buff, allChanges.filter(change => change.kind === 'buff').length],
    ['nerf', patchKinds.nerf, allChanges.filter(change => change.kind === 'nerf').length],
  ];
  const sections = patch.sections.map(section => patchSection(section, kind ? [kind] : Object.keys(patchKinds))).join('');
  main.innerHTML = `<section class="page patch-page">
    <header class="patch-release${patch.previewImage ? ' has-patch-cover' : ''}">
      <div class="patch-release-copy">
        <p class="patch-version"><strong>${escape(patch.version)} 업데이트</strong>${patch.channel ? `<span class="chip">${escape(patch.channel)}</span>` : ''}</p>
        <h1>패치노트</h1>
        <p class="patch-intro">직업과 장비의 밸런스 변경 사항을 확인하세요.</p>
        ${shareControls()}
      </div>
      ${patch.previewImage ? `<img class="patch-cover" src="${escape(assetUrl(patch.previewImage))}" alt="${escape(patch.previewImageAlt || '')}" decoding="async">` : ''}
    </header>
    ${patchNotes.length > 1 ? `<nav class="filters patch-version-list" aria-label="패치 버전">
      ${patchNotes.map(item => `<a class="filter${item === patch ? ' active' : ''}" href="${patchPath(item.id, kind)}"${item === patch ? ' aria-current="page"' : ''}>${escape(item.version)}</a>`).join('')}
    </nav>` : ''}
    <nav class="filters patch-filters" aria-label="변경 유형">
      ${filters.map(([value, label, count]) => `<a class="filter patch-filter patch-filter-${value || 'all'}${value === kind ? ' active' : ''}" href="${patchPath(id, value)}"${value === kind ? ' aria-current="true"' : ''}><span>${label}</span><span class="patch-filter-count">${count}건</span></a>`).join('')}
    </nav>
    ${sections || empty('표시할 변경 사항이 없습니다.', '다른 변경 유형을 선택해 주세요.')}
  </section>`;
  const sharePath = '/patches/' + idPath(patch.id) + (patch.previewImage ? '?preview=card' : '');
  bindLibraryPage({
    path: patchPath(patch.id), title: patch.version + ' 업데이트', label: '패치노트',
    image: patch.previewImage || '/assets/beryndia-observatory.webp',
  });
  bindShareControls(sharePath, patchShareMessage(patch));
}

function ruleChapterPath(id) {
  return '#/rules?chapter=' + idPath(id);
}

function ruleChapterArtwork(rule) {
  const painting = ruleArtwork[rule.id];
  return painting ? `/assets/beryndia-${painting}.webp` : rule.image || '/assets/beryndia-archive.webp';
}

function ruleChapterImage(rule) {
  return escape(assetUrl(ruleChapterArtwork(rule)));
}

function rulesPage(query) {
  const chapters = gameData.rules;
  const chapter = query.get('chapter');
  const selected = chapter ? chapters.find(rule => rule.id === chapter) || chapters[0] : undefined;

  if (!selected) {
    main.innerHTML = `<section class="page rulebook-page">
      ${titleBlock('미니베르디아 룰북', '경기 시작부터 장비 성장, 보스와 전쟁까지 필요한 규칙을 찾아보세요.')}
      <nav class="rulebook-picker" aria-label="룰북 차례">
        ${chapters.map(rule => `<a class="rulebook-card" href="${ruleChapterPath(rule.id)}">
          <img src="${ruleChapterImage(rule)}" alt="">
          <div class="rulebook-card-copy">
            <h2>${escape(rule.title)}</h2>
            <p>${escape(rule.summary)}</p>
          </div>
          ${icon('right')}
        </a>`).join('')}
      </nav>
    </section>`;
    return;
  }

  document.title = selected.title + ' | 미니베르디아 룰북';
  main.innerHTML = `<section class="page rulebook-page">
    ${backLink('#/rules', '룰북 차례로')}
    <div class="rulebook-reader">
      <article>
        <header class="rulebook-cover">
          <img src="${ruleChapterImage(selected)}" alt="">
          <div>
            <h1>${escape(selected.title)}</h1>
            <p>${escape(selected.summary)}</p>
          </div>
        </header>
        <div class="rulebook-actions">${shareControls({ linkOnly: true })}</div>
        ${selected.id === 'advanced-paths' ? '<div class="rulebook-actions"><a class="button button-accent" href="#/relics">고대 유물 도감</a><a class="button button-outline" href="#/weapons">신화 유물 도감</a><a class="button button-outline" href="#/rifts">균열 무기 도감</a></div>' : ''}
        ${selected.id === 'bosses' ? '<div class="rulebook-actions"><a class="button button-accent" href="#/bosses">보스 무기 도감</a></div>' : ''}
        ${selected.id === 'war' ? `<div class="rulebook-actions"><a class="button button-outline" href="${ruleChapterPath('war-law')}">전쟁 법전 보기 ${icon('right')}</a></div>` : ''}
        <div class="rulebook-sections">
          ${selected.sections.map(section => {
            const listTag = section.ordered ? 'ol' : 'ul';
            return `<section class="rulebook-section">
              <h2>${escape(section.title)}</h2>
              <${listTag}>${section.items.map(item => `<li>${escape(item)}</li>`).join('')}</${listTag}>
            </section>`;
          }).join('')}
        </div>
      </article>
      <nav class="rulebook-contents" aria-label="룰북 차례">
        <h2>룰북 차례</h2>
        ${chapters.map(rule => `<a href="${ruleChapterPath(rule.id)}"${rule === selected ? ' aria-current="page"' : ''}>
          <img src="${ruleChapterImage(rule)}" alt="" loading="lazy">
          <span>${escape(rule.title)}</span>
          ${icon('right')}
        </a>`).join('')}
      </nav>
    </div>
  </section>`;
  const rulePath = ruleChapterPath(selected.id);
  bindLibraryPage({ path: rulePath, title: selected.title, label: '룰북', image: ruleChapterArtwork(selected) });
  bindShareControls(rulePath.slice(1));
}

function comparePath(left, right) {
  const params = new URLSearchParams();
  for (const [side, selection] of Object.entries({ left, right })) {
    if (selection?.catalog && selection.id) params.set(side, `${selection.catalog}:${selection.id}`);
  }
  return '#/compare' + (params.size ? '?' + params : '');
}

function comparisonSelection(value) {
  if (!value?.includes(':')) return;
  const [catalog, ...parts] = value.split(':');
  const id = parts.join(':');
  const item = catalog === 'classes' ? classById(id) : guideEquipment(catalog, id);
  if (item) return { catalog, id, item };
}

function comparisonGroups(selections) {
  const orderedInputs = ['패시브', ...inputOrder];
  const groups = new Map(orderedInputs.map(input => [normalizeCatalogQuery(input), { input, left: [], right: [] }]));
  const aliases = new Map(inputOrder.flatMap((input, index) => [
    [normalizeCatalogQuery(skillInputs.get(input).label), normalizeCatalogQuery(input)],
    [['l', 'r', 'ss', 'sl', 'sr'][index], normalizeCatalogQuery(input)],
  ]));
  for (const [side, selection] of Object.entries(selections)) {
    if (!selection) continue;
    const { catalog, item } = selection;
    const skills = catalog === 'classes' ? item.skills : equipmentSkillSet(item.skills);
    for (const skill of skills) {
      const input = skill.kind === 'passive' ? '패시브' : skill.input || skill.trigger || '기타 조작';
      const normalized = normalizeCatalogQuery(input);
      const key = aliases.get(normalized) || normalized;
      if (!groups.has(key)) groups.set(key, { input, left: [], right: [] });
      groups.get(key)[side].push(skill);
    }
  }
  return [...groups.values()].filter(group => group.left.length || group.right.length);
}

function comparisonTime(seconds) {
  return Number.isFinite(seconds) ? seconds + '초' : '시간 미표기';
}

function comparisonDetailsRequired(skill) {
  return skill.condition || skill.variants?.length || skill.cooldownAlternatives?.length || skill.cooldownNote;
}

function comparisonDifference(group) {
  if (group.input === '패시브' || group.left.length !== 1 || group.right.length !== 1) return;
  const [left, right] = [group.left[0], group.right[0]];
  if (left.stage && right.stage && left.stage !== right.stage) return;
  if (![left, right].every(skill => !comparisonDetailsRequired(skill) && Number.isFinite(skill.cooldown) && skill.cooldown > 0)) return;

  const difference = Math.round((right.cooldown - left.cooldown) * 1000) / 1000;
  if (difference) return { side: difference > 0 ? 'left' : 'right', seconds: Math.abs(difference) };
}

function comparisonValues(skills, passive, difference) {
  if (!skills.length) return '<span class="compare-table-empty">없음</span>';
  if (passive) return `<span class="compare-time">${skills.length}개</span>`;
  const times = [...new Set(skills.flatMap(skill => [skill.cooldown,
    ...(skill.cooldownAlternatives || []).map(alternative => alternative.cooldown),
  ]).filter(Number.isFinite))];
  const notes = [
    skills.length > 1 && `${skills.length}개 스킬`,
    skills.some(comparisonDetailsRequired) && '조건 확인',
    difference && comparisonTime(difference) + ' 짧음',
  ].filter(Boolean);
  return `<span class="compare-time">${times.length
    ? times.map(value => `<span>${comparisonTime(value)}</span>`).join('')
    : '<span class="compare-table-empty">시간 미표기</span>'}</span>
    ${notes.length ? `<small class="compare-table-note">${notes.join(' · ')}</small>` : ''}`;
}

function comparisonSkillDetails(skill) {
  const alternatives = skill.cooldownAlternatives || [];
  return `<div class="compare-skill">
    ${skillRow({ ...skill, input: '', trigger: '' })}
    ${alternatives.length || skill.cooldownNote ? `<div class="compare-conditions">
      ${alternatives.length ? `<dl>${alternatives.map(({ label, cooldown }) => `<div><dt>${escape(label)}</dt><dd>${comparisonTime(cooldown)}</dd></div>`).join('')}</dl>` : ''}
      ${skill.cooldownNote ? `<p>${escape(skill.cooldownNote)}</p>` : ''}
    </div>` : ''}
  </div>`;
}

function comparisonPage(query) {
  const selections = { left: comparisonSelection(query.get('left')), right: comparisonSelection(query.get('right')) };
  const { left, right } = selections;
  const sides = Object.keys(selections);
  const sideLabels = { left: '첫 번째', right: '두 번째' };
  const catalogs = ['classes', ...guideCatalogs()];
  const groups = left && right ? comparisonGroups(selections).map(group => ({
    ...group,
    label: skillInputs.get(group.input)?.label || group.input,
    difference: comparisonDifference(group),
  })) : [];
  const initialGroup = Math.max(0, groups.findIndex(group => group.input !== '패시브' && group.left.length && group.right.length));
  const selectionHint = left || right ? '함께 비교할 대상을 선택하세요.' : '비교할 직업이나 장비를 두 개 선택하세요.';
  const swapControl = `<button type="button" class="compare-swap" data-compare-swap aria-label="좌우 바꾸기" title="좌우 바꾸기"${left || right ? '' : ' disabled'}>⇄</button>`;
  const selectedNames = sides.map(side => selections[side]?.item.name).filter(Boolean);
  const comparisonTitle = selectedNames.length ? `${selectedNames.join(' vs ')} 스킬 비교` : '직업·장비 비교';
  document.title = `${comparisonTitle} | 미니베르디아`;

  function describeSide(side) {
    const selection = selections[side];
    if (!selection) return '';
    const { item, catalog } = selection;
    const catalogType = equipmentCatalogs[catalog];
    const route = (catalogType?.route || '#/classes') + '/' + idPath(item.id);
    return `<div class="compare-slot-actions">
      <a class="section-link" href="${route}" aria-label="${escape(item.name)} 도감 보기">도감 보기</a>
      <button type="button" class="compare-clear" data-compare-clear="${side}" aria-label="${sideLabels[side]} 대상 비우기">비우기</button>
    </div>`;
  }

  function groupMarkup(group) {
    return `<div class="compare-detail-head">
      <h2 id="compare-detail-title">${escape(group.label)} 상세</h2>
      <button type="button" class="compare-return" data-compare-summary>${icon('left')} 쿨타임 표로</button>
    </div>
      <div class="compare-pair">${sides.map(side => {
        const { item } = selections[side];
        const skills = group[side];
        return `<div class="compare-cell">
          <p class="compare-cell-name">${catalogName(item.name, item)}</p>
          ${item.notes && skills.some(comparisonDetailsRequired) ? `<p class="compare-item-note">${escape(item.notes)}</p>` : ''}
          ${skills.length ? skills.map(comparisonSkillDetails).join('') : '<p class="compare-missing">해당 조작에 스킬이 없습니다.</p>'}
        </div>`;
      }).join('')}</div>`;
  }

  main.innerHTML = `<section class="page comparison-page">
    ${titleBlock('직업·장비 비교', '조작별 쿨타임을 훑고 필요한 스킬만 열어보세요.')}
    <div class="compare-slots">${sides.map(side => `<div class="compare-slot" data-compare-slot="${side}">
      <button type="button" class="compare-picker guide-picker-trigger" data-compare-pick="${side}" aria-haspopup="dialog"></button>
      ${describeSide(side)}
    </div>`).join(swapControl)}</div>
    ${left || right ? `<div class="compare-tools">
      ${left && right ? bookmarkButton() : ''}
      <button type="button" class="button button-outline" data-compare-share>${icon('link')} 비교 링크 복사</button>
      <p class="compare-share-status" role="status"></p>
      <textarea class="compare-share-fallback" readonly hidden rows="2" aria-label="비교 링크"></textarea>
    </div>` : ''}
    ${groups.length ? `<section class="compare-summary" aria-labelledby="compare-summary-title">
      <h2 id="compare-summary-title">조작별 쿨타임</h2>
      <table class="compare-table" aria-labelledby="compare-summary-title">
        <thead><tr>
          <th scope="col">조작</th>
          ${sides.map(side => `<th scope="col">${catalogName(selections[side].item.name, selections[side].item)}</th>`).join('')}
        </tr></thead>
        <tbody>${groups.map((group, index) => `<tr>
          <th scope="row"><button type="button" data-compare-group="${index}" aria-controls="compare-detail" aria-pressed="${index === initialGroup}">
            ${escape(group.label)} ${icon('right')}
          </button></th>
          ${sides.map(side => {
            const difference = group.difference?.side === side ? group.difference.seconds : 0;
            return `<td${difference ? ' class="compare-faster"' : ''}>${comparisonValues(group[side], group.input === '패시브', difference)}</td>`;
          }).join('')}
        </tr>`).join('')}</tbody>
      </table>
    </section>
    <section id="compare-detail" class="compare-detail skill-section" aria-labelledby="compare-detail-title" tabindex="-1">${groupMarkup(groups[initialGroup])}</section>` :
      `<p class="compare-selection-hint">${escape(selectionHint)}</p>`}
  </section>`;

  function changeSide(side, selection) {
    const next = { ...selections, [side]: selection };
    goToRoute(comparePath(next.left, next.right));
  }

  for (const side of sides) {
    const selection = selections[side];
    const trigger = main.querySelector(`[data-compare-pick="${side}"]`);
    const gear = equipmentCatalogs[selection?.catalog];
    const item = selection?.item;
    const image = item && (gear ? equipmentImage(item, gear) : artworkSource(item));
    const label = item ? sideLabels[side] + ' · ' + (gear?.label || '직업') : sideLabels[side];
    updateGuidePicker(trigger, label, item?.name || '대상 선택', image, item);
    trigger.addEventListener('click', () => openGuidePicker({
      selected: selection || {}, catalogs, includeClasses: true, emptyLabel: '선택 비우기',
      choose(next) { changeSide(side, next); },
    }));
    main.querySelector(`[data-compare-clear="${side}"]`)?.addEventListener('click', () => changeSide(side));
  }
  main.querySelector('[data-compare-swap]').addEventListener('click', () => {
    if (goToRoute(comparePath(right, left))) main.querySelector('[data-compare-swap]').focus({ preventScroll: true });
  });
  if (left && right) bindLibraryPage({
    path: comparePath(left, right), title: selectedNames.join(' vs '), label: '스킬 비교', image: '/assets/silver-sword.png',
  });
  main.querySelector('[data-compare-share]')?.addEventListener('click', async () => {
    const status = main.querySelector('.compare-share-status');
    const fallback = main.querySelector('.compare-share-fallback');
    const link = publicSite + comparePath(left, right).slice(1);
    try {
      await navigator.clipboard.writeText(link);
      fallback.hidden = true;
      status.textContent = '비교 링크를 복사했어요.';
    } catch {
      fallback.value = link;
      fallback.hidden = false;
      fallback.focus();
      fallback.select();
      status.textContent = '선택된 링크를 복사해 주세요.';
    }
  });

  const summary = main.querySelector('.compare-summary');
  const detail = main.querySelector('#compare-detail');
  const groupButtons = [...main.querySelectorAll('[data-compare-group]')];
  summary?.addEventListener('click', event => {
    const row = event.target.closest('tbody tr');
    if (!row) return;
    const button = row.querySelector('[data-compare-group]');
    groupButtons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    detail.innerHTML = groupMarkup(groups[Number(button.dataset.compareGroup)]);
    detail.focus({ preventScroll: true });
    detail.scrollIntoView({ block: 'start', behavior: reduceMotion.matches ? 'instant' : 'smooth' });
  });
  detail?.addEventListener('click', event => {
    if (!event.target.closest('[data-compare-summary]')) return;
    const current = summary.querySelector('[aria-pressed="true"]');
    current.focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'start', behavior: reduceMotion.matches ? 'instant' : 'smooth' });
  });
}

const arenaCommands = ['l', 'r', 'ss', 'sl', 'sr'];
const arenaModules = ['game', 'renderer', 'controls', 'ui', 'sound'];
let arenaResources;

function loadArena() {
  if (arenaResources) return arenaResources;
  const modules = arenaModules.map(name => localSite
    ? import('data:text/javascript;charset=utf-8,' + encodeURIComponent(localSite.arenaModules[name]))
    : import(`./arena-${name}.js`));
  const data = ['models', 'spells', 'effects', 'melee', 'sounds'].map(name => request(`/arena-${name}.json`));
  arenaResources = Promise.all([...modules, ...data])
    .then(([game, renderer, controls, view, sound, models, spells, effects, melee, sounds]) => ({
      ...game, ...renderer, ...controls, ...view, ...sound, models, spells, effects, melee, sounds,
    })).catch(error => {
      arenaResources = undefined;
      throw error;
    });
  return arenaResources;
}

function arenaSlots(skills, spells, effects, sounds, color) {
  return inputOrder.flatMap((command, index) => {
    const choices = skills.filter(skill => skill.kind !== 'passive' && (skill.input || skill.trigger) === command);
    const skill = choices.find(candidate => !candidate.condition) || choices[0];
    if (!skill) return [];
    const input = arenaCommands[index];
    return [{ input, name: skill.name, cooldown: Number.isFinite(skill.cooldown) ? skill.cooldown : 0,
      color, spell: spells?.[input], effect: effects?.[input], sounds: sounds?.[input] }];
  });
}

function arenaLoadout(arena, { activeKey, equippedKeys, bossKeys }) {
  const catalogs = [['classes', gameData.classes], ...guideCatalogs().map(id => [id, equipmentData.get(id).weapons])];
  const items = catalogs.flatMap(([catalog, entries]) => entries.flatMap(item => {
    const key = `${catalog}:${item.id}`;
    const model = arena.models[key];
    if (!model?.length) return [];
    const equipment = equipmentCatalogs[catalog];
    const color = hexColor.test(item.nameColor) ? item.nameColor : '#91d7c4';
    const skills = equipment ? equipmentSkillSet(item.skills) : item.skills;
    const image = assetUrl(equipment ? equipmentImage(item, equipment) : artworkSource(item));
    return [{ key, catalog, name: item.name, image, color, model,
      slots: arenaSlots(skills, arena.spells[key], arena.effects[key], arena.sounds[key], color), meleeProfile: arena.melee[key] }];
  }));
  const start = items.find(item => item.key === activeKey);
  if (!start) throw new Error('무기 모델을 찾을 수 없어요.');
  return { start, loadout: { items, activeKey, equippedKeys, bossKeys } };
}

const practiceCatalogs = {
  classes: { name: '직업 무기', image: 'pack-sword-gold.png', hint: '함께 사용할 고대 유물이나 균열 무기를 하나 고를 수 있어요.' },
  relics: { name: '고대 유물', image: 'relic-ercanis.webp', hint: '직업 무기와 함께 장착할 고대 유물을 골라 주세요.' },
  rifts: { name: '균열 무기', image: 'rift-steelline.webp', hint: '직업 무기와 함께 장착할 균열 무기를 골라 주세요.' },
  weapons: { name: '신화 유물', image: 'final-sea-axe.webp', hint: '신화 유물은 단독으로 장착해요.' },
  bosses: { name: '보스 무기', image: 'boss-greymore.webp', hint: '연습할 보스 무기를 개수 제한 없이 담으세요.' },
};
const practiceSecondaryCatalogs = new Set(['relics', 'rifts']);
const duelStatBudget = 300;
const duelPresets = {
  balanced: { name: '균형', stats: { strength: 100, agility: 100, adventure: 100 } },
  attack: { name: '공격', stats: { strength: 180, agility: 80, adventure: 40 } },
  endurance: { name: '생존', stats: { strength: 70, agility: 50, adventure: 180 } },
};

function drawDuelSetup() {
  return `<section class="duel-setup" aria-labelledby="duel-setup-title">
    <div class="duel-setup-heading">
      <h2 id="duel-setup-title">대련 스탯</h2><output aria-live="polite" data-duel-budget></output>
    </div>
    <div class="duel-presets" role="group" aria-label="스탯 프리셋">
      ${Object.entries(duelPresets).map(([key, { name }]) => `<button type="button" data-duel-preset="${key}" aria-pressed="${key === 'balanced'}">${name}</button>`).join('')}
    </div>
    <div class="duel-stats">
      ${Object.entries(guideStats).map(([key, label]) => `<label><span>${label}</span>
        <input type="number" min="0" max="${duelStatBudget}" step="1" inputmode="numeric" required data-duel-stat="${key}" value="${duelPresets.balanced.stats[key]}">
      </label>`).join('')}
    </div>
    <fieldset class="duel-difficulty">
      <legend>AI 난이도</legend>
      <label><input type="radio" name="duel-difficulty" value="normal" checked><span>일반</span></label>
      <label><input type="radio" name="duel-difficulty" value="veteran"><span>숙련</span></label>
      <label><input type="radio" name="duel-difficulty" value="adaptive"><span>적응형 · 최상</span></label>
    </fieldset>
    <p class="duel-difficulty-note" data-duel-difficulty-note hidden>AI가 교전 중 거리, 회피 방향, 공격 타이밍을 기억하고 대응해요.</p>
  </section>`;
}

function practiceItemKey(selection) {
  return `${selection.catalog}:${selection.id}`;
}

function practiceArtwork(selection) {
  const catalog = equipmentCatalogs[selection.catalog];
  return catalog ? equipmentImage(selection.item, catalog) : artworkSource(selection.item);
}

function practiceLoadoutPath(primary, secondary, bosses, duel = false) {
  const query = new URLSearchParams();
  if (duel) query.set('mode', 'duel');
  const first = primary || bosses[0];
  if (first) query.set('item', practiceItemKey(first));
  if (secondary) query.set('secondary', practiceItemKey(secondary));
  for (const boss of primary ? bosses : bosses.slice(1)) query.append('boss', practiceItemKey(boss));
  return '#/practice' + (query.size ? '?' + query : '');
}

function practiceSlot(selection, label, slot, fallback) {
  if (!selection) {
    return `<div class="practice-equip-slot practice-equip-empty"><span class="practice-slot-art">${icon('sword')}</span>
      <span><small>${label}</small><strong>${fallback}</strong></span></div>`;
  }
  const { item } = selection;
  return `<div class="practice-equip-slot"><span class="practice-slot-art">
      <img src="${escape(assetUrl(practiceArtwork(selection)))}" alt=""></span>
    <span><small>${label}</small><strong>${catalogName(item.name, item)}</strong></span>
    <button class="practice-remove" type="button" data-practice-remove="${escape(slot)}" aria-label="${escape(item.name)} 빼기">×</button>
  </div>`;
}

function practicePage(query) {
  const isDuel = query.get('mode') === 'duel';
  const pageTitle = isDuel ? 'AI 대련' : '스킬 연습장';
  const initialSelection = comparisonSelection(query.get('item'));
  const initial = !isDuel || initialSelection?.catalog === 'classes' ? initialSelection : undefined;
  const available = ['classes', ...guideCatalogs().filter(id => !isDuel || id === 'relics')];
  const requestedSecondary = comparisonSelection(query.get('secondary'));
  let primary = initial?.catalog === 'bosses' ? undefined : initial;
  let secondary = primary?.catalog === 'classes' && practiceSecondaryCatalogs.has(requestedSecondary?.catalog)
    && available.includes(requestedSecondary.catalog) ? requestedSecondary : undefined;
  const bosses = new Map();
  for (const value of [initial, ...query.getAll('boss').map(comparisonSelection)]) {
    if (!isDuel && value?.catalog === 'bosses') bosses.set(practiceItemKey(value), value);
  }
  let catalog = initial?.catalog || 'classes';
  if (!initial && bosses.size) catalog = 'bosses';

  main.innerHTML = `<section class="page practice-page" ${isDuel ? 'data-practice-duel' : ''}>
    <header class="practice-hero">
      <div class="practice-intro">
        <h1>${pageTitle}</h1>
        <p>${isDuel ? '직업 무기와 고대 유물을 골라 랜덤 AI 상대와 1대1로 겨루세요.' : '사용할 무기를 골라 허수아비에게 콤보를 연습하세요.'}</p>
      </div>
      ${isDuel ? '<ul class="duel-rules" aria-label="대련 규칙"><li>레벨 <strong>30</strong></li><li>스탯 <strong>300</strong></li><li>제한 <strong>5분</strong></li></ul>' : ''}
    </header>
    <nav class="practice-modes" aria-label="수련 모드">
      <a data-practice-mode="training" href="${practicePath()}" ${isDuel ? '' : 'aria-current="page"'}>${icon('history')} 허수아비 연습</a>
      <a data-practice-mode="duel" href="${duelPath}" ${isDuel ? 'aria-current="page"' : ''}>${icon('sword')} AI 대련</a>
    </nav>
    <div class="practice-workbench">
      <section class="practice-armory" aria-labelledby="practice-armory-title">
        <div class="practice-armory-head">
          <h2 id="practice-armory-title">무기 선택</h2>
          <label class="practice-armory-search">
            <span class="visually-hidden">현재 분류에서 무기 검색</span>
            ${icon('search')}<input type="search" data-practice-search placeholder="무기 검색" autocomplete="off">
          </label>
        </div>
        <div class="practice-armory-tabs" role="group" aria-label="무기 분류">
          ${Object.entries(practiceCatalogs).filter(([id]) => available.includes(id)).map(([id, meta]) => `
            <button type="button" data-practice-tab="${id}" aria-pressed="false">
              <img src="${escape(assetUrl('/assets/' + meta.image))}" alt=""><span>${meta.name}</span>
            </button>`).join('')}
        </div>
        <div class="practice-catalog-heading">
          <p data-practice-hint></p><output data-practice-count aria-live="off"></output>
        </div>
        <div class="practice-armory-items" data-practice-items></div>
      </section>
      <div class="practice-loadout">
        <section class="practice-equipped" aria-labelledby="practice-loadout-title">
          <h2 id="practice-loadout-title">내 무기 구성</h2>
          <div data-practice-primary></div>
          <div data-practice-secondary></div>
          ${isDuel ? '' : `<div class="practice-boss-selection">
            <div class="practice-boss-heading">
              <h3>보스 무기 <span data-practice-boss-count></span></h3>
              ${available.includes('bosses') ? '<button class="practice-change-tab" type="button" data-practice-show-bosses>무기 담기</button>' : ''}
            </div>
            <div data-practice-bosses></div>
          </div>`}
        </section>
        ${isDuel ? drawDuelSetup() : ''}
        <section class="practice-loadout-commit" aria-label="${isDuel ? '대련 시작' : '수련장 입장'}">
          <button type="button" class="button button-accent" data-practice-launch aria-haspopup="dialog" disabled>
            ${icon('sword')}<span>${isDuel ? 'AI 상대 찾기' : '스킬 사용'}</span>${icon('arrow')}
          </button>
          ${isDuel ? '<p class="duel-ready-hint" data-duel-ready-hint></p>' : ''}
          <p class="practice-launch-status" role="status"></p>
        </section>
        <div class="practice-loadout-links" data-practice-links hidden>
          <a class="section-link" data-practice-codex></a>
          ${shareControls({ linkOnly: true })}
        </div>
      </div>
    </div>
    <div class="practice-control-summary" aria-label="${isDuel ? '대련 조작' : '수련장 조작'}">
      <span><kbd>W A S D</kbd> 이동</span><span><kbd>W + R</kbd> 또는 <kbd>W ×2</kbd> 달리기</span><span><kbd>Space</kbd> 점프</span>
      <span><kbd>Shift</kbd> 웅크리기</span>${isDuel ? '<span><kbd>1–4</kbd> 무기·아이템 선택</span>' : '<span><kbd>E</kbd> 인벤토리</span><span><kbd>1</kbd> <kbd>2</kbd> 장비 전환</span>'}
    </div>
  </section>`;

  const page = main.querySelector('.practice-page');
  const armory = page.querySelector('.practice-armory');
  const tabs = armory.querySelectorAll('[data-practice-tab]');
  const search = page.querySelector('[data-practice-search]');
  const hint = page.querySelector('[data-practice-hint]');
  const count = page.querySelector('[data-practice-count]');
  const cards = page.querySelector('[data-practice-items]');
  const primarySlot = page.querySelector('[data-practice-primary]');
  const secondarySlot = page.querySelector('[data-practice-secondary]');
  const bossSlots = page.querySelector('[data-practice-bosses]');
  const bossCount = page.querySelector('[data-practice-boss-count]');
  const links = page.querySelector('[data-practice-links]');
  const codex = page.querySelector('[data-practice-codex]');
  const launch = page.querySelector('[data-practice-launch]');
  const status = page.querySelector('.practice-launch-status');
  const modeLinks = page.querySelectorAll('[data-practice-mode]');
  const statsInputs = [...page.querySelectorAll('[data-duel-stat]')];
  const statBudget = page.querySelector('[data-duel-budget]');
  const readyHint = page.querySelector('[data-duel-ready-hint]');
  const presets = page.querySelectorAll('[data-duel-preset]');
  const firstItem = () => primary || bosses.values().next().value;
  const path = () => practiceLoadoutPath(primary, secondary, [...bosses.values()], isDuel);
  bindShareControls(() => path().slice(1));
  const refreshBookmark = bindLibraryPage(() => {
    const first = firstItem();
    if (first) return { path: path(), title: first.item.name, label: pageTitle, image: practiceArtwork(first) };
  });
  const catalogEntries = new Map(available.map(id => [id, id === 'classes' ? gameData.classes : equipmentData.get(id).weapons]));
  let closeArena;
  let loading = false;

  function selectedStats() {
    return Object.fromEntries(statsInputs.map(input => [input.dataset.duelStat, Number(input.value)]));
  }

  function updateLaunch() {
    if (!isDuel) {
      launch.disabled = !firstItem() || loading;
      return;
    }
    const stats = selectedStats();
    const current = Object.values(stats).reduce((sum, value) => sum + value, 0);
    const validStats = current === duelStatBudget && statsInputs.every(input => input.validity.valid);
    statBudget.textContent = `${current} / ${duelStatBudget}`;
    statBudget.dataset.complete = String(validStats);
    for (const preset of presets) {
      const values = duelPresets[preset.dataset.duelPreset].stats;
      preset.setAttribute('aria-pressed', String(validStats && Object.keys(values).every(key => stats[key] === values[key])));
    }
    readyHint.textContent = !primary ? '직업 무기를 골라 주세요.' : !secondary ? '고대 유물을 골라 주세요.' :
      !validStats ? '세 스탯에 총 300점을 배분해 주세요.' : '';
    launch.disabled = loading || !primary || !secondary || !validStats;
  }

  function drawCatalog(focusKey) {
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.practiceTab === catalog));
    const isSecondary = practiceSecondaryCatalogs.has(catalog);
    const needsClass = isSecondary && primary?.catalog !== 'classes';
    hint.textContent = needsClass
      ? primary?.catalog === 'weapons' ? '신화 유물과 함께 장착할 수 없어요. 직업 무기를 먼저 골라 주세요.'
        : '조합을 만들려면 직업 무기를 먼저 골라 주세요.'
      : isDuel && catalog === 'classes' ? '직업 무기 하나를 고른 뒤 고대 유물을 장착하세요.' : practiceCatalogs[catalog].hint;
    const filter = normalizeCatalogQuery(search.value);
    const matches = catalogEntries.get(catalog).filter(item => normalizeCatalogQuery(item.name).includes(filter));
    count.textContent = `${matches.length}개`;
    const selectedKeys = new Set([primary, secondary, ...bosses.values()].filter(Boolean).map(practiceItemKey));
    cards.innerHTML = matches.length ? matches.map(item => {
      const selection = { catalog, id: item.id, item };
      const key = practiceItemKey(selection);
      const selected = selectedKeys.has(key);
      const tone = hexColor.test(item.nameColor) ? item.nameColor : '#dbc194';
      return `<button type="button" class="practice-armory-card" data-practice-item="${escape(key)}"
        aria-pressed="${selected}" style="--practice-item-tone:${tone}" ${needsClass && !selected ? 'disabled' : ''}>
        <span class="practice-card-art"><img src="${escape(assetUrl(practiceArtwork(selection)))}" alt="" loading="lazy"></span>
        <span class="practice-card-state" aria-hidden="true">${selected ? '✓' : '+'}</span>
        <span class="practice-card-label">
          <strong>${catalogName(item.name, item)}</strong>
          <small>${escape(item.roles?.slice(0, 2).join(' · ') || practiceCatalogs[catalog].name)}</small>
        </span>
      </button>`;
    }).join('') : '<p class="practice-armory-empty">검색한 무기가 없어요.</p>';
    if (focusKey) [...cards.querySelectorAll('[data-practice-item]')]
      .find(card => card.dataset.practiceItem === focusKey)?.focus({ preventScroll: true });
  }

  function drawLoadout({ persist = false, focusKey } = {}) {
    const first = firstItem();
    document.title = (first ? `${first.item.name} ${pageTitle}` : pageTitle) + ' | 미니베르디아';
    primarySlot.innerHTML = practiceSlot(primary, primary ? practiceCatalogs[primary.catalog].name : '주 무기', 'primary', '직업 무기 · 신화 유물');
    secondarySlot.innerHTML = primary?.catalog === 'weapons' ?
      '<p class="practice-mythic-note">신화 유물은 단독으로 장착해요.</p>' :
      practiceSlot(secondary, secondary ? practiceCatalogs[secondary.catalog].name : '보조 무기', 'secondary',
        primary ? (isDuel ? '고대 유물' : '고대 유물 · 균열 무기') : '직업 무기 선택 후 추가');
    if (bossSlots) {
      bossCount.textContent = bosses.size ? String(bosses.size) : '';
      bossSlots.innerHTML = bosses.size
        ? [...bosses].map(([key, boss]) => practiceSlot(boss, '보스 무기', key)).join('')
        : '<p>필요한 만큼 따로 담을 수 있어요.</p>';
    }
    links.hidden = !first;
    if (first) {
      codex.href = appHref((equipmentCatalogs[first.catalog]?.route || '#/classes') + '/' + idPath(first.id));
      codex.innerHTML = `${icon('book')} ${escape(first.item.name)} 도감 보기 ${icon('right')}`;
    }
    for (const link of modeLinks) {
      const toDuel = link.dataset.practiceMode === 'duel';
      link.href = appHref(toDuel
        ? practiceLoadoutPath(primary?.catalog === 'classes' ? primary : undefined, secondary?.catalog === 'relics' ? secondary : undefined, [], true)
        : practiceLoadoutPath(primary, secondary, [...bosses.values()]));
    }
    updateLaunch();
    if (persist) {
      replaceRoute(path());
      status.textContent = '';
      links.querySelector('.share-status').textContent = '';
      links.querySelector('.share-fallback').hidden = true;
      refreshBookmark();
    }
    drawCatalog(focusKey);
  }

  search.addEventListener('input', () => drawCatalog());
  for (const difficulty of page.querySelectorAll('input[name="duel-difficulty"]')) {
    difficulty.addEventListener('change', () => {
      page.querySelector('[data-duel-difficulty-note]').hidden = difficulty.value !== 'adaptive';
    });
  }
  for (const input of statsInputs) input.addEventListener('input', updateLaunch);
  page.addEventListener('click', event => {
    const preset = event.target.closest('[data-duel-preset]');
    if (preset) {
      const { stats } = duelPresets[preset.dataset.duelPreset];
      for (const input of statsInputs) input.value = stats[input.dataset.duelStat];
      updateLaunch();
      return;
    }
    const tab = event.target.closest('[data-practice-tab], [data-practice-show-bosses]');
    if (tab) {
      const next = tab.dataset.practiceTab || 'bosses';
      if (catalog !== next) {
        catalog = next;
        search.value = '';
        drawCatalog();
      }
      if (!armory.contains(tab)) {
        [...tabs].find(button => button.dataset.practiceTab === catalog)?.focus({ preventScroll: true });
        armory.scrollIntoView({ block: 'nearest', behavior: reduceMotion.matches ? 'instant' : 'smooth' });
      }
      return;
    }
    const item = event.target.closest('[data-practice-item]');
    if (item && !item.disabled) {
      const key = item.dataset.practiceItem;
      const selection = comparisonSelection(key);
      if (selection.catalog === 'bosses') {
        if (bosses.has(key)) bosses.delete(key);
        else bosses.set(key, selection);
      } else if (practiceSecondaryCatalogs.has(selection.catalog)) {
        if (primary?.catalog !== 'classes') return;
        secondary = secondary?.id === selection.id && secondary.catalog === selection.catalog ? undefined : selection;
      } else {
        primary = selection;
        if (selection.catalog === 'weapons') secondary = undefined;
      }
      drawLoadout({ persist: true, focusKey: key });
      return;
    }
    const remove = event.target.closest('[data-practice-remove]');
    if (remove) {
      const slot = remove.dataset.practiceRemove;
      if (slot === 'primary') {
        primary = undefined;
        secondary = undefined;
      } else if (slot === 'secondary') {
        secondary = undefined;
      } else {
        bosses.delete(slot);
      }
      drawLoadout({ persist: true });
      [...tabs].find(button => button.dataset.practiceTab === catalog)?.focus({ preventScroll: true });
    }
  });
  drawLoadout();
  if (query.get('item') && !initial && !bosses.size) status.textContent = '링크의 무기를 찾을 수 없어요. 목록에서 골라 주세요.';

  launch.addEventListener('click', async () => {
    const first = firstItem();
    if (launch.disabled || !first || loading || closeArena) return;
    const activeKey = practiceItemKey(first);
    const equippedKeys = [primary, secondary].filter(Boolean).map(practiceItemKey);
    const bossKeys = [...bosses.keys()];
    const stats = isDuel ? selectedStats() : undefined;
    const difficulty = page.querySelector('input[name="duel-difficulty"]:checked')?.value;
    loading = true;
    updateLaunch();
    status.textContent = isDuel ? 'AI 상대와 대련장을 준비하고 있어요.' : '수련장을 불러오는 중이에요.';
    try {
      const [arena, siteAudio] = await Promise.all([loadArena(), siteAudioReady]);
      if (!page.isConnected) return;
      const { start, loadout } = arenaLoadout(arena, { activeKey, equippedKeys, bossKeys });
      let duel;
      if (isDuel) {
        if (!loadout.items.some(item => item.key === equippedKeys[1])) {
          status.textContent = '이 고대 유물은 대련에서 불러올 수 없어요. 다른 유물을 골라 주세요.';
          return;
        }
        const rivals = loadout.items.filter(item => item.key !== activeKey && item.catalog === 'classes'
          && item.slots.some(slot => arena.hasArenaDamage(slot.spell)));
        if (!rivals.length) throw new Error('대련 상대의 스킬 데이터를 찾을 수 없어요.');
        const opponent = rivals[Math.floor(Math.random() * rivals.length)];
        const support = loadout.items.filter(item => item.catalog === 'relics'
          && item.slots.some(slot => arena.hasArenaDamage(slot.spell)));
        const opponentSupport = support[Math.floor(Math.random() * support.length)];
        const builds = Object.values(duelPresets);
        const opponentStats = builds[Math.floor(Math.random() * builds.length)].stats;
        const oath = loadout.items.find(item => item.key === 'bosses:beryndia-oath');
        const oathSlot = oath?.slots.find(slot => slot.input === 'r');
        duel = { opponent, opponentSupport, oathSlot, stats, opponentStats, difficulty, duration: 300 };
      }
      closeArena = arena.openTrainingArena({
        ...start, ...arena, loadout, duel, escape, siteAudio, onClose() {
          closeArena = undefined;
          if (page.isConnected) launch.focus({ preventScroll: true });
        },
      });
      status.textContent = '';
    } catch (error) {
      status.textContent = `3D ${isDuel ? '대련장' : '수련장'}을 열 수 없어요. 브라우저의 WebGL 지원을 확인한 뒤 다시 시도해 주세요.`;
      console.error(error);
    } finally {
      loading = false;
      updateLaunch();
    }
  });
  return () => closeArena?.();
}

function notFound() {
  setAtmosphereScene();
  main.innerHTML = `<section class="page">${titleBlock('페이지를 찾을 수 없습니다', '주소를 확인하거나 홈으로 돌아가세요.', '<a href="#/" class="button button-outline">홈으로</a>')}</section>`;
}

function setAtmosphereScene(next) {
  if (!atmosphere || next === atmosphere.dataset.scene) return;

  atmosphere.querySelector('.atmosphere-scene-outgoing')?.remove();
  const layer = atmosphere.querySelector('.atmosphere-scene');
  let outgoing;
  if (next && atmosphere.dataset.scene && !reduceMotion.matches && layer?.animate) {
    const previous = getComputedStyle(atmosphere);
    if (previous.display !== 'none') {
      outgoing = layer.cloneNode(false);
      outgoing.classList.add('atmosphere-scene-outgoing');
      outgoing.style.setProperty('--scene-image', previous.getPropertyValue('--scene-image'));
      outgoing.style.setProperty('--scene-pan', getComputedStyle(layer, '::before').transform);
      layer.after(outgoing);
    }
  }

  if (next) atmosphere.dataset.scene = next;
  else delete atmosphere.dataset.scene;
  if (!outgoing) return;

  const fade = () => {
    if (!outgoing.isConnected) return;
    const remove = () => outgoing.remove();
    if (reduceMotion.matches) {
      remove();
      return;
    }
    outgoing.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' })
      .finished.then(remove, remove);
  };
  const sceneUrl = getComputedStyle(atmosphere).getPropertyValue('--scene-image').trim().match(/^url\("(.+)"\)$/)?.[1];
  if (sceneUrl && typeof Image.prototype.decode === 'function') {
    const art = new Image();
    art.src = sceneUrl;
    art.decode().then(fade, fade);
  } else {
    fade();
  }
}

function render({ focus = false, restoreScroll = false } = {}) {
  if (!gameData) return;
  const entry = historyEntry();
  if (focus && renderedUrl === location.href && renderedEntry === entry) return;
  rememberPosition();
  practiceCleanup?.();
  practiceCleanup = undefined;
  const sequence = ++pageSequence;
  const pathname = location.pathname.replace(/\/$/, '') || '/';
  const shareRoute = sharePathPattern.test(pathname) ? pathname + location.search : '';
  const fragment = location.hash.startsWith('#/') ? location.hash.slice(1) : '';
  const [path, search] = (fragment || shareRoute || '/').split('?');
  if (useSharePaths && fragment && sharePathPattern.test(path)) {
    history.replaceState(history.state, '', path + (search ? '?' + search : ''));
  }
  renderedUrl = location.href;
  renderedEntry = entry;
  const [, section = '', detail = '', ...extra] = path.split('/');
  const params = new URLSearchParams(search);
  const key = section || 'home';
  const page = key === 'rules' ? path + (params.get('chapter') || '') : path;
  const position = restoreScroll ? pagePositions.get(entry) : undefined;
  main.classList.toggle('page-entering', renderedPage !== page && !position?.y && !codexTransition);
  renderedPage = page;
  skillObserver?.disconnect();
  skillObserver = undefined;
  setAtmosphereScene(atmosphericPages.has(key) ? key : undefined);
  atmosphere?.style.removeProperty('--scene-tone');
  for (const nav of document.querySelectorAll('[data-nav]')) {
    if (nav.dataset.nav === key || (nav.dataset.nav === 'weapons' && Object.hasOwn(equipmentCatalogs, key))) nav.setAttribute('aria-current', 'page');
    else nav.removeAttribute('aria-current');
  }
  document.title = siteTitle;
  let id;
  try {
    id = decodeURIComponent(detail);
  } catch {
    notFound();
    restorePagePosition(position, focus);
    return;
  }
  let pending;
  if (extra.length || !path.startsWith('/')) notFound();
  else if (key === 'home' && !id) homePage(sequence);
  else if (key === 'classes') id ? classPage(id) : classesPage(params);
  else if (key === 'class-guides') {
    const job = classById(id);
    if (!id) classesPage(params, { guides: true });
    else if (job) pending = guidesPage(params, sequence, job);
    else notFound();
  } else if (key === 'guides') {
    if (id === 'new') newGuidePage(params);
    else if (id) pending = guidePage(id, sequence);
    else pending = guidesPage(params, sequence);
  } else if (Object.hasOwn(equipmentCatalogs, key)) pending = weaponsPage(key, id, params, sequence);
  else if (key === 'rules' && !id) rulesPage(params);
  else if (key === 'patches') pending = patchPage(id, params, sequence);
  else if (key === 'compare' && !id) comparisonPage(params);
  else if (key === 'practice' && !id) practiceCleanup = practicePage(params);
  else notFound();
  restorePagePosition(position, focus, pending, sequence);
}

let codexTransition;
main.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const card = event.target.closest('a[data-codex-transition]');
  if (!card || reduceMotion.matches || typeof document.startViewTransition !== 'function') return;
  const thumbnail = card.querySelector('.card-art img');
  if (!thumbnail?.complete || !thumbnail.naturalWidth) return;
  if (codexTransition) {
    codexTransition.skipTransition();
    return;
  }

  const root = document.documentElement;
  const origin = location.href;
  const destination = card.getAttribute('href');
  let artwork;
  thumbnail.style.viewTransitionName = 'codex-weapon';
  root.classList.add('codex-art-transition');
  const clear = () => {
    thumbnail.style.removeProperty('view-transition-name');
    artwork?.style.removeProperty('view-transition-name');
    root.classList.remove('codex-art-transition');
    codexTransition = undefined;
  };

  try {
    codexTransition = document.startViewTransition(async () => {
      if (location.href !== origin || !card.isConnected) return;
      goToRoute(destination);
      const detail = main.querySelector('.codex-detail');
      detail?.classList.add('codex-art-arrived');
      artwork = detail?.querySelector('.detail-heading .card-art img');
      if (artwork?.src !== thumbnail.src) return;
      artwork.style.viewTransitionName = 'codex-weapon';
      artwork.loading = 'eager';
      await artwork.decode().catch(() => {});
    });
  } catch {
    clear();
    return;
  }
  event.preventDefault();
  codexTransition.ready.catch(() => {});
  codexTransition.finished.then(clear, clear);
});

document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  main.focus();
});
const spotlightTargets = '.class-card, .catalog-category, .guide-row, .guide-picker-option, .home-library-card, .rulebook-card, .patch-change-link';
let spotlightPointer;
let spotlightFrame = 0;

function stopSpotlight() {
  if (spotlightFrame) cancelAnimationFrame(spotlightFrame);
  spotlightFrame = 0;
  spotlightPointer = undefined;
}

function paintSpotlight(time) {
  spotlightFrame = 0;
  const point = spotlightPointer;
  if (!point || !pointerEffects.matches || !point.card.isConnected || !point.card.matches(':hover')) {
    stopSpotlight();
    return;
  }

  const elapsed = Math.min(32, time - (point.time ?? time));
  const progress = 1 - Math.exp(-elapsed / 43);
  point.time = time;
  point.x += (point.targetX - point.x) * progress;
  point.y += (point.targetY - point.y) * progress;
  const moving = Math.max(Math.abs(point.targetX - point.x), Math.abs(point.targetY - point.y)) > 0.5;
  if (!moving) {
    point.x = point.targetX;
    point.y = point.targetY;
  }
  const bounds = point.card.getBoundingClientRect();
  point.card.style.setProperty('--spotlight-x', `${(point.x - bounds.left).toFixed(1)}px`);
  point.card.style.setProperty('--spotlight-y', `${(point.y - bounds.top).toFixed(1)}px`);
  point.card.classList.add('spotlight-ready');
  if (moving) spotlightFrame = requestAnimationFrame(paintSpotlight);
}

main.addEventListener('pointermove', event => {
  if (!pointerEffects.matches || event.pointerType !== 'mouse') return;
  const card = event.target.closest(spotlightTargets);
  if (!card) {
    stopSpotlight();
    return;
  }
  const { clientX, clientY } = event;
  if (spotlightPointer?.card !== card) spotlightPointer = { card, x: clientX, y: clientY };
  spotlightPointer.targetX = clientX;
  spotlightPointer.targetY = clientY;
  if (!spotlightFrame) spotlightFrame = requestAnimationFrame(paintSpotlight);
}, { passive: true });
main.addEventListener('pointerleave', stopSpotlight);
pointerEffects.addEventListener('change', stopSpotlight);
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const input = main.querySelector('input[type="search"]');
  if (input) {
    event.preventDefault();
    input.focus();
  }
});
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.addEventListener('hashchange', () => render({ focus: true, restoreScroll: true }));
window.addEventListener('popstate', () => render({ focus: true, restoreScroll: true }));
reduceMotion.addEventListener('change', () => {
  if (!reduceMotion.matches) return;
  atmosphere?.querySelector('.atmosphere-scene-outgoing')?.remove();
  codexTransition?.skipTransition();
});

try {
  const catalogLoad = Promise.allSettled(Object.keys(equipmentCatalogs).map(async section => {
    equipmentData.set(section, await request('/' + section + '.json'));
  }));
  [gameData] = await Promise.all([request('/game-data.json'), catalogLoad]);
  enablePublicLinks();
  bindGlobalSearch();
  bindLibrary();
  render();
} catch (error) {
  console.error(error);
  main.innerHTML = '<section class="page">' + empty('전투 도감을 불러올 수 없습니다.', '새로고침한 뒤 다시 시도해 주세요.') + '</section>';
}
