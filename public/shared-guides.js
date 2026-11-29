(function () {
  const repositoryUrl = 'https://github.com/Kldro/Beryndia';
  const issuesApi = 'https://api.github.com/repos/Kldro/Beryndia/issues';
  const header = /^<!-- beryndia-guide:v1\r?\n([^\r\n]+)\r?\n-->\r?\n/;
  const statNames = ['strength', 'agility', 'adventure'];
  let cachedGuides;
  let cachedAt = 0;
  let loading;

  function metadata(fields) {
    const format = {};
    const equipment = fields.equipment;
    if (['weapons', 'relics', 'rifts'].includes(equipment?.catalog) &&
        typeof equipment.id === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(equipment.id)) {
      format.equipment = { catalog: equipment.catalog, id: equipment.id };
    }
    if (format.equipment?.catalog !== 'weapons' && typeof fields.classId === 'string' && fields.classId.length <= 100) {
      format.classId = fields.classId;
    }
    const localId = fields.localId ?? fields.id;
    if (typeof localId === 'string' && /^[\w-]{1,100}$/.test(localId)) format.localId = localId;
    const stats = {};
    for (const name of statNames) {
      const value = fields.stats?.[name];
      if (Number.isSafeInteger(value) && value >= 0) stats[name] = value;
    }
    if (Object.keys(stats).length) format.stats = stats;
    return format;
  }

  function createDraft(fields) {
    const title = fields.title.trim();
    const details = JSON.stringify(metadata(fields)).replaceAll('>', '\\u003e');
    const body = `<!-- beryndia-guide:v1\n${details}\n-->\n\n${fields.body.trim()}`;
    const url = new URL(`${repositoryUrl}/issues/new`);
    url.searchParams.set('title', title);
    url.searchParams.set('body', body);
    const needsPaste = url.href.length > 6000;
    if (needsPaste) url.searchParams.delete('body');
    return { url: url.href, title, body, needsPaste };
  }

  function parseIssue(issue) {
    if (issue.pull_request || issue.state !== 'open' || !Number.isSafeInteger(issue.number)) return;
    const title = issue.title?.trim();
    const author = issue.user?.login;
    const match = typeof issue.body === 'string' && issue.body.match(header);
    if (!title || title.length > 100 || !author || !match) return;
    const body = issue.body.slice(match[0].length).trim();
    if (!body || body.length > 6000) return;

    let details;
    try {
      details = metadata(JSON.parse(match[1]));
    } catch {
      return;
    }
    return {
      id: `github-${issue.number}`,
      title,
      author,
      classId: '',
      body,
      createdAt: issue.created_at,
      url: `${repositoryUrl}/issues/${issue.number}`,
      ...details,
    };
  }

  async function loadIssues() {
    const url = new URL(issuesApi);
    url.search = 'state=open&sort=created&direction=desc&per_page=100';
    const signal = AbortSignal.timeout(8_000);
    const guides = [];
    let page = 1;
    let issues;
    do {
      url.searchParams.set('page', page++);
      const response = await fetch(url, { credentials: 'omit', cache: 'no-cache', signal });
      if (!response.ok) throw new Error('GitHub에 등록된 공략을 불러오지 못했습니다.');
      issues = await response.json();
      if (!Array.isArray(issues)) throw new Error('공유 공략 목록 형식을 확인해 주세요.');
      for (const issue of issues) {
        const guide = parseIssue(issue);
        if (guide) guides.push(guide);
      }
    } while (issues.length === 100);
    return guides;
  }

  function list({ refresh = false } = {}) {
    if (!refresh && cachedGuides && Date.now() - cachedAt < 15_000) return Promise.resolve(cachedGuides);
    loading ??= loadIssues().then(guides => {
      cachedGuides = guides;
      cachedAt = Date.now();
      return guides;
    }).finally(() => { loading = undefined; });
    return loading;
  }

  globalThis.beryndiaSharedGuides = { list, createDraft };
}());
