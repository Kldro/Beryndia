import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const site = new URL(process.argv[2] || 'https://beryndia.tierroom-bb8916c91d92.workers.dev');
const files = [
  'app.js', 'styles.css', 'arena-game.js', 'arena-renderer.js', 'arena-ui.js', 'arena-controls.js', 'arena-sound.js',
  'arena-spells.json', 'arena-sounds.json', 'arena-effects.json', 'arena-melee.json', 'arena-models.json',
  'weapons.json', 'relics.json', 'patch-notes.json',
];

// A Windows checkout may use CRLF even when the build ran on Linux.
function digest(contents) {
  return createHash('sha256').update(contents.replaceAll('\r\n', '\n')).digest('hex');
}

const duelUrl = new URL('/practice?mode=duel', site);
const duelPage = await fetch(duelUrl, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30000) });
if (!duelPage.ok) throw new Error(duelUrl.pathname + duelUrl.search + ' HTTP ' + duelPage.status);
if (!(await duelPage.text()).includes('<title>AI 대련 | 미니베르디아</title>')) {
  console.error('MISMATCH', duelUrl.pathname + duelUrl.search, 'AI 대련 제목을 찾을 수 없습니다.');
  process.exitCode = 1;
} else {
  console.log('OK', duelUrl.pathname + duelUrl.search);
}

console.log(site.origin);
for (const file of files) {
  const local = await readFile(new URL('../public/' + file, import.meta.url), 'utf8');
  const url = new URL('/' + file, site);
  const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(file + ' HTTP ' + response.status);
  const actual = digest(await response.text());
  const expected = digest(local);
  if (actual !== expected) {
    console.error('MISMATCH', file, { expected, actual });
    process.exitCode = 1;
  } else {
    console.log('OK', file, actual.slice(0, 12));
  }
}
