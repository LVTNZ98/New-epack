const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'product-detail.html'), 'utf8');

function extract(start, end) {
  const first = html.indexOf(start);
  const last = html.indexOf(end, first);
  assert.ok(first >= 0 && last > first, `Cannot find ${start}`);
  return html.slice(first, last);
}

function createHarness(minOrderQuantity = 500) {
  const elements = {
    quantity: { value: '', options: ['', '500', '1000', '5000', '10000', 'custom'].map(value => ({ value })) },
    customQuantity: { value: '' },
    customQuantityField: {},
    length: { value: '100' },
    width: { value: '100' },
    height: { value: '100' },
    material: { value: 'Kraft' },
    finish: { value: 'Cán mờ' },
    logoPlacement: { value: 'FRONT' },
    removeEpackLogo: { checked: false }
  };
  const context = { elements, product: { category: 'bag', minOrderQuantity } };
  vm.createContext(context);
  vm.runInContext(`
    const $=id=>elements[id];
    const studio=false;
    let logoAsset=null, artworkAsset=null, logoName='';
    function dimensionsAreValid(){return true}
    ${extract('function minimumQuantity(){', '\n      function setConfigFields(){')}
    ${extract('function currentConfig(){', '\n      async function updatePrice(){')}
    globalThis.setQuantity=setQuantity;
    globalThis.currentConfig=currentConfig;
    globalThis.configurationError=configurationError;
  `, context);
  return context;
}

test('custom quantities are restored and used instead of the selected preset', () => {
  const context = createHarness();
  context.setQuantity(1500);
  assert.equal(context.elements.quantity.value, 'custom');
  assert.equal(context.elements.customQuantityField.hidden, false);
  assert.equal(context.elements.customQuantity.disabled, false);
  assert.equal(context.elements.customQuantity.value, '1500');
  assert.equal(context.currentConfig().quantity, 1500);
  assert.equal(context.configurationError(), '');

  context.setQuantity(5000);
  assert.equal(context.elements.quantity.value, '5000');
  assert.equal(context.elements.customQuantityField.hidden, true);
  assert.equal(context.elements.customQuantity.disabled, true);
  assert.equal(context.currentConfig().quantity, 5000);
});

test('custom quantities must be whole numbers within the product limits', () => {
  const context = createHarness(1000);
  for (const quantity of ['', '999', '1500.5', '100001']) {
    context.setQuantity(quantity);
    assert.match(context.configurationError(), /1\.000.*100\.000/);
  }
  for (const quantity of ['1000', '1250', '100000']) {
    context.setQuantity(quantity);
    assert.equal(context.configurationError(), '');
  }
});
