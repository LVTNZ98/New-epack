const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const storeSource = fs.readFileSync(path.join(__dirname, '..', 'js', 'store.js'), 'utf8');

function createStore() {
  const values = new Map();
  const window = {
    localStorage: {
      getItem: key => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value)
    },
    addEventListener: () => {},
    dispatchEvent: () => {}
  };
  vm.runInNewContext(storeSource, {
    window,
    CustomEvent: class {},
    console,
    Date,
    Math
  });
  return { store: window.EPackStore, values };
}

test('cart and checkout reject out-of-range specs, unsupported materials, and quantities below MOQ', () => {
  const { store, values } = createStore();
  const boxConfig = { dimensions: [120, 80, 45], material: 'Kraft', finish: 'Cán mờ', quantity: 1000 };

  assert.throws(
    () => store.addToCart('box-1', { ...boxConfig, dimensions: [2001, 80, 45] }),
    /Kích thước/
  );
  assert.throws(
    () => store.addToCart('box-1', { ...boxConfig, material: 'Decal nhựa' }),
    /Chất liệu/
  );
  assert.throws(
    () => store.addToCart('label-1', {
      dimensions: [65, 45, 1],
      material: 'Decal nhựa',
      finish: 'Cán mờ',
      quantity: 500
    }),
    /Số lượng/
  );

  const item = store.addToCart('box-1', boxConfig);
  values.set('epack.marketplace.v1.cart', JSON.stringify([{
    ...item,
    config: { ...item.config, dimensions: [2001, 80, 45] }
  }]));
  assert.throws(() => store.validateCart(), /Kích thước/);

  const missingQuantity = { ...item };
  delete missingQuantity.quantity;
  values.set('epack.marketplace.v1.cart', JSON.stringify([missingQuantity]));
  assert.throws(() => store.validateCart(), /Số lượng/);
});
