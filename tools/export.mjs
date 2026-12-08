import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';

const publicDir = new URL('../public/', import.meta.url);
const assetsDir = new URL('assets/', publicDir);
const output = resolve(process.argv[2] || 'Beryndia.html');
const imageTypes = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
};

const [html, css, app, gameDataJson, weaponDataJson, relicDataJson, riftDataJson, bossDataJson, patchNotesJson, sharedGuidesScript, guideStoreScript, assetFiles] = await Promise.all([
  readFile(new URL('index.html', publicDir), 'utf8'),
  readFile(new URL('styles.css', publicDir), 'utf8'),
  readFile(new URL('app.js', publicDir), 'utf8'),
  readFile(new URL('game-data.json', publicDir), 'utf8'),
  readFile(new URL('weapons.json', publicDir), 'utf8'),
  readFile(new URL('relics.json', publicDir), 'utf8'),
  readFile(new URL('rifts.json', publicDir), 'utf8'),
  readFile(new URL('bosses.json', publicDir), 'utf8'),
  readFile(new URL('patch-notes.json', publicDir), 'utf8'),
  readFile(new URL('shared-guides.js', publicDir), 'utf8'),
  readFile(new URL('guide-store.js', publicDir), 'utf8'),
  readdir(assetsDir),
]);
const arenaModules = Object.fromEntries(await Promise.all(['game', 'renderer', 'controls', 'ui', 'sound'].map(async name =>
  [name, await readFile(new URL(`arena-${name}.js`, publicDir), 'utf8')])));
const arenaData = Object.fromEntries(await Promise.all(['models', 'spells', 'effects', 'melee', 'sounds', 'audio', 'audio-paths'].map(async name => {
  const path = `/arena-${name}.json`;
  return [path, JSON.parse(await readFile(new URL(path.slice(1), publicDir), 'utf8'))];
})));
const [siteAudioModule, audioImportModule] = await Promise.all(
  ['site-audio.js', 'arena-audio-import.js'].map(name => readFile(new URL(name, publicDir), 'utf8')),
);
const audioTypes = { '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const audioFiles = new Set(['audio/song12.ogg', 'audio/song32.ogg']);
for (const variations of Object.values(arenaData['/arena-audio.json'])) {
  for (const variation of variations) {
    const src = typeof variation === 'string' ? variation : variation.src;
    audioFiles.add(src.replace(/^\//, ''));
  }
}
const audioEntries = await Promise.all([...audioFiles].map(async file => {
  const source = new URL(file, publicDir);
  if (!source.href.startsWith(publicDir.href)) throw new Error(`Invalid audio file path: ${file}`);
  const clip = await readFile(source);
  return [`/${file}`, `data:${audioTypes[extname(file)]};base64,${clip.toString('base64')}`];
}));

const assetEntries = await Promise.all(assetFiles.filter((name) => imageTypes[extname(name)]).map(async (name) => {
  const image = await readFile(new URL(encodeURIComponent(name), assetsDir));
  const uri = `data:${imageTypes[extname(name)]};base64,${image.toString('base64')}`;
  return [`/assets/${name}`, uri];
}));
const assets = Object.fromEntries([...assetEntries, ...audioEntries]);

function inlineAssets(markup) {
  return markup.replace(/\/assets\/[\w.-]+/g, (path) => {
    if (!assets[path]) throw new Error(`Missing export asset: ${path}`);
    return assets[path];
  });
}

function scriptJson(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

function offlineSite(gameData, weaponData, relicData, riftData, bossData, patchData, imageAssets, arenaModules, arenaData) {
  const storageKey = 'beryndia-offline-guides-v1';
  const catalogs = { weapons: weaponData, relics: relicData, rifts: riftData, bosses: bossData };

  function readGuides() {
    try {
      const guides = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(guides)) return guides;
    } catch {
      throw new Error('이 브라우저에서 저장된 공략을 읽을 수 없습니다.');
    }
    throw new Error('저장된 공략 데이터의 형식을 확인해 주세요.');
  }

  function checkedGuideStats(input) {
    if (input === undefined) return;
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new Error('공략 스탯 형식을 확인해 주세요.');
    }

    const stats = {};
    for (const [key, label] of [['strength', '힘'], ['agility', '민첩'], ['adventure', '모험']]) {
      const value = input[key];
      if (value === undefined || (typeof value === 'string' && !value.trim())) continue;
      if (!Number.isSafeInteger(value) || value < 0) {
        throw new Error(`${label} 항목에는 0 이상의 정수가 필요합니다.`);
      }
      stats[key] = value;
    }
    if (Object.keys(stats).length) return stats;
  }

  async function request(path, options) {
    if (path === '/game-data.json') return gameData;
    if (path === '/weapons.json') return weaponData;
    if (path === '/relics.json') return relicData;
    if (path === '/rifts.json') return riftData;
    if (path === '/bosses.json') return bossData;
    if (path === '/patch-notes.json') return patchData;
    if (Object.hasOwn(arenaData, path)) return arenaData[path];
    if (path !== '/api/guides') throw new Error('다운로드한 사이트에서 사용할 수 없는 기능입니다.');

    const guides = readGuides();
    if (options?.method !== 'POST') return { guides };

    const fields = JSON.parse(options.body);
    const equipment = fields.equipment;
    if (equipment != null &&
        (!Object.hasOwn(catalogs, equipment.catalog) ||
          !catalogs[equipment.catalog].weapons.some(item => item.id === equipment.id) ||
          (equipment.catalog === 'weapons' && fields.classId?.trim()))) {
      throw new Error('공략에 연결할 장비를 확인해 주세요.');
    }
    const guide = {
      id: crypto.randomUUID(),
      title: fields.title.trim(),
      author: fields.author.trim(),
      classId: fields.classId || '',
      body: fields.body.trim(),
      createdAt: new Date().toISOString(),
    };
    if (equipment) guide.equipment = { catalog: equipment.catalog, id: equipment.id };
    const stats = checkedGuideStats(fields.stats);
    if (stats) guide.stats = stats;
    try {
      localStorage.setItem(storageKey, JSON.stringify([guide, ...guides]));
    } catch {
      throw new Error('브라우저 저장 공간에 공략을 저장하지 못했습니다.');
    }
    return { guide };
  }

  const clips = arenaData['/arena-audio.json'];
  const clipUrl = src => imageAssets['/' + src.replace(/^\//, '')] || src;
  for (const [sound, variations] of Object.entries(clips)) {
    clips[sound] = variations.map(variation => typeof variation === 'string'
      ? clipUrl(variation) : { ...variation, src: clipUrl(variation.src) });
  }
  return { assets: imageAssets, arenaModules, request };
}

const guideStoreUrl = process.env.BERYNDIA_SUPABASE_URL;
const guideStoreKey = process.env.BERYNDIA_SUPABASE_PUBLISHABLE_KEY;
if ((guideStoreUrl || guideStoreKey) && (
  !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(guideStoreUrl || '') ||
  !/^sb_publishable_[A-Za-z0-9_-]+$/.test(guideStoreKey || '')
)) {
  throw new Error('Set the Supabase Project URL and sb_publishable_ key. Do not use a secret key.');
}
const guideStoreConfig = guideStoreUrl ? { url: guideStoreUrl, key: guideStoreKey } : null;

const stylesheet = '<link rel="stylesheet" href="/styles.css">';
const appScript = '<script type="module" src="/app.js"></script>';
if (!html.includes(stylesheet) || !html.includes(appScript) || !app.includes('beryndiaOffline')) {
  throw new Error('The site entry point is missing the assets or offline adapter required for export.');
}
const script = `globalThis.beryndiaOffline = (${offlineSite})(${scriptJson(JSON.parse(gameDataJson))}, ${scriptJson(JSON.parse(weaponDataJson))}, ${scriptJson(JSON.parse(relicDataJson))}, ${scriptJson(JSON.parse(riftDataJson))}, ${scriptJson(JSON.parse(bossDataJson))}, ${scriptJson(JSON.parse(patchNotesJson))}, ${scriptJson(assets)}, ${scriptJson(arenaModules)}, ${scriptJson(arenaData)});\nObject.assign(globalThis.beryndiaOffline, ${scriptJson({ siteAudioModule, audioImportModule })});`;
const standalone = inlineAssets(html)
  .replace(stylesheet, () => `<style>\n${inlineAssets(css)}\n</style>`)
  .replace(appScript, () => `<script>
${sharedGuidesScript.replace(/<\/script/gi, '<\\/script')}
${guideStoreScript}
globalThis.beryndiaGuideStore = globalThis.beryndiaConnectGuideStore(${scriptJson(guideStoreConfig)});
</script>\n<script type="module">\n${script}\n${app.replace(/<\/script/gi, '<\\/script')}\n</script>`);

await mkdir(dirname(output), { recursive: true });
await writeFile(output, standalone);
console.log(output);
