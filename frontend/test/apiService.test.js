const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const apiServiceSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'apiService.js'), 'utf8');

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
