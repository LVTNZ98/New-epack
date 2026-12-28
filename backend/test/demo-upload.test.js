const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { saveDesignAsset } = require('../src/services/uploadService');

test('demo logo and artwork are accepted as design uploads', async () => {
  const uploadDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'epack-demo-upload-'));
  try {
    for (const [fileName, assetType] of [
      ['customer-logo.png', 'logo'],
      ['custom-artwork.png', 'artwork']
    ]) {
      const buffer = await fs.readFile(path.join(__dirname, fileName));
      const result = await saveDesignAsset({
        file: { originalname: fileName, buffer },
        assetType,
        uploadDirectory,
        publicBaseUrl: 'http://localhost:5000/uploads'
      });
      assert.equal(result.success, true);
      assert.equal(result.assetType, assetType);
      assert.equal(result.fileName, fileName);
      const storedName = path.basename(new URL(result.fileUrl).pathname);
      assert.deepEqual(await fs.readFile(path.join(uploadDirectory, storedName)), buffer);
    }
  } finally {
    await fs.rm(uploadDirectory, { recursive: true, force: true });
  }
});
