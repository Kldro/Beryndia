(function () {
  function connect(config) {
    if (!config) return;
    const endpoint = new URL('/rest/v1/beryndia_guides', config.url);
    const legacyColumns = 'id,title,author,class_id,body,stats,created_at';
    let columns = legacyColumns + ',equipment';
    const headers = { apikey: config.key, 'Content-Type': 'application/json' };

    function asGuide(row) {
      return {
        id: 'db-' + row.id,
        title: row.title,
        author: row.author,
        classId: row.class_id,
        body: row.body,
        stats: row.stats,
        ...(row.equipment ? { equipment: row.equipment } : {}),
        createdAt: row.created_at,
        published: true,
      };
    }

    async function read(url, options) {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(10000), ...options });
      if (!response.ok) {
        const details = await response.json().catch(() => null);
        if (!options && url.searchParams.get('select')?.endsWith(',equipment') && details?.code === '42703') {
          // Existing projects can load their guides before applying the new column migration.
          columns = legacyColumns;
          url.searchParams.set('select', columns);
          return read(url);
        }
        if (options?.method === 'POST' && details?.code === 'PGRST204') {
          throw new Error('공개 장비 공략을 저장하려면 Supabase의 공략 테이블을 업데이트해 주세요.');
        }
        throw new Error(options?.method === 'POST'
          ? '공개 등록에 실패했습니다. 입력한 내용은 작성 화면에 남아 있습니다.'
          : '공개 공략을 불러오지 못했습니다.');
      }
      return response.json();
    }

    async function list() {
      const url = new URL(endpoint);
      url.searchParams.set('select', columns);
      url.searchParams.set('order', 'created_at.desc,id.desc');
      const results = [];
      const size = 100;
      for (let offset = 0; ; offset += size) {
        url.searchParams.set('limit', size);
        url.searchParams.set('offset', offset);
        const page = await read(url);
        results.push(...page);
        if (page.length < size) return results.map(asGuide);
      }
    }

    async function get(id) {
      const url = new URL(endpoint);
      url.searchParams.set('select', columns);
      url.searchParams.set('id', 'eq.' + id.slice(3));
      const [row] = await read(url);
      return row ? asGuide(row) : undefined;
    }

    async function create(guide) {
      const [row] = await read(endpoint, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=representation' },
        body: JSON.stringify({
          title: guide.title.trim(),
          author: guide.author.trim(),
          class_id: guide.classId || '',
          body: guide.body.trim(),
          stats: guide.stats || null,
          ...(guide.equipment ? { equipment: guide.equipment } : {}),
        }),
      });
      return asGuide(row);
    }

    return { list, get, create };
  }

  globalThis.beryndiaConnectGuideStore = connect;
}());
