(function () {
  function connect(config) {
    if (!config) return;
    const endpoint = new URL('/rest/v1/beryndia_guides', config.url);
    const columns = 'id,title,author,class_id,body,stats,created_at';
    const headers = { apikey: config.key, 'Content-Type': 'application/json' };

    function asGuide(row) {
      return {
        id: 'db-' + row.id,
        title: row.title,
        author: row.author,
        classId: row.class_id,
        body: row.body,
        stats: row.stats,
        createdAt: row.created_at,
        published: true,
      };
    }

    async function read(url, options) {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(10000), ...options });
      if (!response.ok) {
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
          class_id: guide.classId,
          body: guide.body.trim(),
          stats: guide.stats || null,
        }),
      });
      return asGuide(row);
    }

    return { list, get, create };
  }

  globalThis.beryndiaConnectGuideStore = connect;
}());
