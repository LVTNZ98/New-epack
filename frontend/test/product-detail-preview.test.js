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

function uploadHarness(upload, studio = true) {
  const elements = {};
  const modes = [];
  const errors = [];
  const context = {
    studio,
    elements,
    modes,
    errors,
    console,
    URL: { createObjectURL: () => 'blob:local-preview', revokeObjectURL() {} },
    window: { EPackUploadService: { uploadDesignAsset: upload } }
  };
  vm.createContext(context);
  vm.runInContext(`
    let logoAsset=null, artworkAsset=null, logoName='';
    const uploadTokens={logo:0,artwork:0}, activeObjectUrls=new Set();
    const $=id=>elements[id]||(elements[id]={});
    const ui={toast:message=>errors.push(message)};
    function updateBrandPreviews(){}
    function sync3DPreview(){}
    function updatePrice(){}
    async function setPreviewMode(mode){modes.push(mode)}
    ${extract('async function previewFile(file,assetType){', "\n      $('logoInput').addEventListener")}
    globalThis.previewFile=previewFile;
    globalThis.getAsset=type=>type==='logo'?logoAsset:artworkAsset;
  `, context);
  return context;
}

test('successful studio uploads switch to 3D while preserving the server URL', async () => {
  for (const type of ['logo', 'artwork']) {
    const context = uploadHarness(async () => ({ fileName: 'demo.png', fileUrl: 'http://localhost:5000/uploads/demo.png' }));
    await context.previewFile({ name: 'demo.png' }, type);
    assert.equal(context.getAsset(type).fileUrl, 'http://localhost:5000/uploads/demo.png');
    assert.equal(context.getAsset(type).previewUrl, 'blob:local-preview');
    assert.equal(context.elements[`${type}Preview`].src, 'blob:local-preview');
    assert.equal(context.modes.join(), '3d');
  }
});

test('failed or stale uploads do not switch to 3D or clear a newer asset', async () => {
  let rejectOld;
  const oldUpload = new Promise((resolve, reject) => { rejectOld = reject; });
  let calls = 0;
  const context = uploadHarness(() => ++calls === 1
    ? oldUpload
    : Promise.resolve({ fileName: 'new.png', fileUrl: 'blob:new' }));
  const oldResult = context.previewFile({ name: 'old.png' }, 'logo');
  await context.previewFile({ name: 'new.png' }, 'logo');
  rejectOld(new Error('old upload failed'));
  await oldResult;
  assert.equal(context.getAsset('logo').fileUrl, 'blob:new');
  assert.equal(context.modes.join(), '3d');
  assert.equal(context.errors.length, 0);

  const failed = uploadHarness(async () => { throw new Error('upload failed'); });
  await failed.previewFile({ name: 'bad.png' }, 'artwork');
  assert.equal(failed.modes.length, 0);
  assert.equal(failed.errors[0], 'upload failed');
});

test('non-studio uploads do not change preview mode', async () => {
  const context = uploadHarness(async () => ({ fileName: 'demo.png', fileUrl: 'blob:demo' }), false);
  await context.previewFile({ name: 'demo.png' }, 'logo');
  assert.equal(context.modes.length, 0);
  assert.equal(context.getAsset('logo').previewUrl, 'blob:demo');
});

function modeHarness() {
  let release;
  const loading = new Promise(resolve => { release = resolve; });
  const elements = {};
  let initCount = 0;
  const context = {
    console,
    elements,
    ensureThreeLoaded: () => loading,
    window: { EPackPreview3D: { init3DViewer: () => {
      initCount++;
      return { setActive() {} };
    } } }
  };
  vm.createContext(context);
  vm.runInContext(`
    let previewMode='2d', viewer3d=null, viewerInitPromise=null, previewRequestId=0, last3DErrorAt=0;
    const studio=true;
    const $=id=>elements[id]||(elements[id]={
      setAttribute(name,value){this[name]=value}
    });
    const ui={toast(){}};
    function updateBrandPreviews(){}
    function sync3DPreview(){}
    ${extract('async function setPreviewMode(mode){', '\n      if(studio){')}
    globalThis.setPreviewMode=setPreviewMode;
  `, context);
  return { context, release, getInitCount: () => initCount };
}

test('concurrent 3D requests initialize one viewer', async () => {
  const { context, release, getInitCount } = modeHarness();
  const first = context.setPreviewMode('3d');
  const second = context.setPreviewMode('3d');
  release();
  await Promise.all([first, second]);
  assert.equal(getInitCount(), 1);
  assert.equal(context.elements.preview3DButton['aria-pressed'], 'true');
});

test('selecting 2D while 3D initializes keeps the 2D view', async () => {
  const { context, release, getInitCount } = modeHarness();
  const pending = context.setPreviewMode('3d');
  await context.setPreviewMode('2d');
  release();
  await pending;
  assert.equal(getInitCount(), 1);
  assert.equal(context.elements.preview2DButton['aria-pressed'], 'true');
  assert.equal(context.elements.preview3DViewer.hidden, true);
});
