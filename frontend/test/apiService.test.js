const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const apiServiceSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'apiService.js'), 'utf8');

test('privacy page renders the published document and labels bundled fallback', async () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'privacy-policy.html'), 'utf8');
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
  const runPage = async (getPublicSiteContent, fetch) => {
    const nodes = {
      privacyContent: { classList: { add() {}, remove() {} }, innerHTML: '', textContent: '' },
      privacyUpdated: { textContent: '' },
      privacyPolicyTitle: { textContent: '' }
    };
    vm.runInNewContext(script, {
      window: { EPackApiService: { getPublicSiteContent } },
      document: { getElementById: id => nodes[id] },
      fetch,
      console: { warn() {}, error() {} }
    });
    await new Promise(resolve => setImmediate(resolve));
    return nodes;
  };
  const published = await runPage(
    async () => ({ title: 'Chính sách mới', content: 'văn bản', contentHtml: '<p>Nội dung mới</p>', updatedAt: '2026-12-28' }),
    () => assert.fail('Published policy should not load the bundled fallback')
  );
  assert.equal(published.privacyContent.innerHTML, '<p>Nội dung mới</p>');
  assert.equal(published.privacyPolicyTitle.textContent, 'Chính sách mới');
  const fallback = await runPage(
    async () => { throw new Error('Backend unavailable'); },
    async () => ({ ok: true, json: async () => ({ content: 'bản mẫu', contentHtml: '<p>Bản mẫu</p>' }) })
  );
  assert.equal(fallback.privacyContent.innerHTML, '<p>Bản mẫu</p>');
  assert.match(fallback.privacyUpdated.textContent, /không tải được chính sách máy chủ/);
});

test('buyer RFQs match numeric session IDs to string backend IDs', async () => {
  const workflow = {
    rfqs: [
      { id: 'RFQ-OWNED', userId: '42', status: 'Pending', bids: [] },
      { id: 'RFQ-OTHER', userId: '84', status: 'Pending', bids: [] }
    ],
    orders: []
  };
  const storage = new Map([['epack.marketplace.v1.workflow', JSON.stringify(workflow)]]);
  const window = {
    EPackBusinessRules: {
      auth: { requireRole: (user, roles) => assert.ok(roles.includes(user.role)) },
      rfqOrder: { STATUS_LABELS: {} }
    },
    EPackMockDb: { getSession: () => ({ id: 42, role: 'Customer', fullName: 'Buyer' }) },
    addEventListener: () => {},
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    }
  };
  const context = {
    window,
    document: { baseURI: 'http://localhost/' },
    fetch: async () => ({ status: 404, ok: false }),
    URL,
    console,
    setTimeout,
    clearTimeout,
    AbortController,
    FormData
  };

  vm.runInNewContext(apiServiceSource, context);

  const rfqs = await window.EPackApiService.getRfqsByBuyer();
  assert.deepEqual(Array.from(rfqs, rfq => rfq.id), ['RFQ-OWNED']);
});

test('admin production orders preserve the static demo dashboard when the Node API is disabled', async () => {
  const window = {
    EPackBusinessRules: {
      auth: { requireRole: (user, roles) => assert.ok(roles.includes(user.role)) },
      rfqOrder: { STATUS_LABELS: {} }
    },
    EPackMockDb: { getSession: () => ({ id: 1, role: 'Admin' }) },
    addEventListener: () => {},
    dispatchEvent: () => {},
    localStorage: { getItem: () => null, setItem: () => {} }
  };
  const context = {
    window,
    document: { baseURI: 'http://localhost/' },
    fetch: async () => ({ status: 404, ok: false }),
    URL,
    CustomEvent: class {
      constructor(type, options = {}) {
        this.type = type;
        this.detail = options.detail;
      }
    },
    console,
    setTimeout,
    clearTimeout,
    AbortController,
    FormData
  };

  vm.runInNewContext(apiServiceSource, context);

  assert.equal(await window.EPackApiService.getAdminProductionOrders(), null);
  assert.ok(window.EPackApiService.getAdminDashboardData().productionOrders.length > 0);
});

test('chat API sends the account token and explicit order-data consent', async () => {
  let requestOptions;
  const window = {
    EPackBusinessRules: { rfqOrder: { STATUS_LABELS: {} } },
    EPackMockDb: {
      getAccessToken: () => 'session-token',
      clearSession: () => assert.fail('A successful chat request must not clear the session')
    },
    addEventListener: () => {},
    dispatchEvent: () => {}
  };
  const context = {
    window,
    document: { baseURI: 'http://localhost/' },
    fetch: async (url, options) => {
      if (options.method === 'HEAD') return { ok: false, status: 404 };
      requestOptions = { url, ...options };
      return {
        ok: true,
        status: 200,
        json: async () => ({ reply: 'Đơn hàng đang được sản xuất.', quota: { limit: 4, used: 1, remaining: 3 } })
      };
    },
    URL,
    URLSearchParams,
    console,
    setTimeout,
    clearTimeout,
    AbortController,
    FormData
  };

  vm.runInNewContext(apiServiceSource, context);
  const response = await window.EPackApiService.sendChatMessage(
    'Đơn hàng của tôi ở đâu?', [], 'http://127.0.0.1:5000/api', undefined, true
  );

  assert.equal(requestOptions.url, 'http://127.0.0.1:5000/api/chat');
  assert.equal(requestOptions.headers.Authorization, 'Bearer session-token');
  assert.deepEqual(JSON.parse(requestOptions.body), {
    message: 'Đơn hàng của tôi ở đâu?',
    history: [],
    includeOrderStatus: true
  });
  assert.equal(response.quota.remaining, 3);
});

test('chat API does not send unauthenticated prompts', async () => {
  const window = {
    EPackBusinessRules: { rfqOrder: { STATUS_LABELS: {} } },
    EPackMockDb: { getAccessToken: () => '' },
    addEventListener: () => {},
    dispatchEvent: () => {}
  };
  const context = {
    window,
    document: { baseURI: 'http://localhost/' },
    fetch: async (url, options) => {
      if (options.method === 'HEAD') return { ok: false, status: 404 };
      assert.fail('Unauthenticated chat must not call the API');
    },
    URL,
    URLSearchParams,
    console,
    setTimeout,
    clearTimeout,
    AbortController,
    FormData
  };
  vm.runInNewContext(apiServiceSource, context);

  await assert.rejects(
    window.EPackApiService.sendChatMessage('Tư vấn sản phẩm', [], 'http://127.0.0.1:5000/api'),
    /Vui lòng đăng nhập/
  );
});
