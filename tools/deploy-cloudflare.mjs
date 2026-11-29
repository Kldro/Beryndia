import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const template = new URL('../cloudflare/wrangler.json', import.meta.url);
const generated = new URL('../cloudflare/.wrangler-deploy.json', import.meta.url);
const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const config = JSON.parse(readFileSync(template, 'utf8'));
const database = config.d1_databases[0];

function run(args, capture = false) {
  return execFileSync(process.execPath, [wrangler, ...args], {
    cwd: project,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
  });
}

function findDatabase() {
  const databases = JSON.parse(run(['d1', 'list', '--json'], true));
  return databases.find(item => item.name === database.database_name);
}

try {
  let existing = findDatabase();
  if (!existing) {
    run(['d1', 'create', database.database_name, '--update-config=false']);
    existing = findDatabase();
  }
  if (!existing?.uuid) throw new Error('Cloudflare D1 데이터베이스 ID를 확인하지 못했습니다.');
  database.database_id = existing.uuid;
  writeFileSync(generated, JSON.stringify(config, null, 2), { mode: 0o600 });
  const configPath = fileURLToPath(generated);
  run(['d1', 'migrations', 'apply', database.database_name, '--remote', '--config', configPath]);
  run(['deploy', '--config', configPath]);
} catch (error) {
  console.error('Cloudflare 배포를 완료하지 못했습니다. 바로 위의 Wrangler 오류를 확인해 주세요.');
  process.exitCode = error.status || 1;
} finally {
  rmSync(generated, { force: true });
}
