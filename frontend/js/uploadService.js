(function () {
  const MAX_FILE_SIZE = 10 * 1024 * 1024;
  const ALLOWED_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.svg', '.webp']);
  const DEFAULT_CONFIG = {
    BACKEND_TYPE: 'mock',
    API_BASE_URL: 'http://localhost:5000/api',
    FEATURE_FLAGS: { USE_REAL_UPLOAD_API: false }
  };
  let configPromise;

  async function getConfig() {
    if (!configPromise) {
      configPromise = (async () => {
        const configUrl = new URL('js/config.js', document.baseURI);
        const probe = await fetch(configUrl, { method: 'HEAD', cache: 'no-store' });
        if (probe.status === 404) return DEFAULT_CONFIG;
        if (!probe.ok && probe.status !== 405) {
          throw new Error(`Không thể đọc js/config.js (HTTP ${probe.status}).`);
        }
        const module = await import(configUrl.href);
        const appConfig = module.APP_CONFIG || {};
        return {
          ...DEFAULT_CONFIG,
          ...appConfig,
          FEATURE_FLAGS: { ...DEFAULT_CONFIG.FEATURE_FLAGS, ...(appConfig.FEATURE_FLAGS || {}) }
        };
      })().catch(error => {
        console.info('E-PACK: js/config.js chưa khả dụng; dùng upload mock.', error);
        return DEFAULT_CONFIG;
      });
    }
    return configPromise;
  }

  function validateFile(file, assetType) {
    if (!file || typeof file.name !== 'string' || !Number.isFinite(Number(file.size))) {
      throw new Error('Vui lòng chọn một tệp đồ họa hợp lệ.');
    }
    if (!['logo', 'artwork'].includes(assetType)) {
      throw new Error('Loại đồ họa không được hỗ trợ.');
    }
    const extension = file.name.match(/\.[^.]+$/)?.[0].toLowerCase() || '';
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      throw new Error('Chỉ nhận file PNG, JPG, JPEG, SVG hoặc WebP.');
    }
    if (Number(file.size) <= 0 || Number(file.size) > MAX_FILE_SIZE) {
      throw new Error('Dung lượng file phải lớn hơn 0 và không vượt quá 10 MB.');
    }
  }

  function createThumbnail(file, objectUrl) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        try {
          if (!image.naturalWidth || !image.naturalHeight) throw new Error('Ảnh không có kích thước hợp lệ.');
          const scale = Math.min(1, 200 / image.naturalWidth, 200 / image.naturalHeight);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Không thể tạo thumbnail trong trình duyệt.');
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          const webpThumbnail = canvas.toDataURL('image/webp', .78);
          resolve(webpThumbnail.startsWith('data:image/webp')
            ? webpThumbnail
            : canvas.toDataURL('image/png'));
        } catch (error) {
          reject(error);
        }
      };
      image.onerror = () => reject(new Error(`Không thể đọc ảnh "${file.name}".`));
      image.src = objectUrl;
    });
  }

  function validateUploadResponse(result, file, assetType) {
    if (!result || result.success !== true || typeof result.fileUrl !== 'string' || !result.fileUrl.trim()
      || typeof result.thumbnailUrl !== 'string' || !result.thumbnailUrl.trim()) {
      throw new Error('Upload API trả về dữ liệu không hợp lệ.');
    }
    return {
      success: true,
      fileUrl: result.fileUrl,
      thumbnailUrl: result.thumbnailUrl,
      fileName: typeof result.fileName === 'string' && result.fileName.trim() ? result.fileName : file.name,
      assetType
    };
  }

  async function uploadDesignAsset(file, assetType) {
    validateFile(file, assetType);
    const config = await getConfig();
    if (config.FEATURE_FLAGS?.USE_REAL_UPLOAD_API === true) {
      if (!config.API_BASE_URL) throw new Error('API_BASE_URL chưa được cấu hình.');
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('assetType', assetType);
      const response = await fetch(`${config.API_BASE_URL.replace(/\/+$/, '')}/uploads/design-asset`, {
        method: 'POST',
        body: formData
      });
      if (!response.ok) throw new Error(`Upload API trả về HTTP ${response.status}.`);
      return validateUploadResponse(await response.json(), file, assetType);
    }

    const objectUrl = URL.createObjectURL(file);
    try {
      const thumbnailUrl = await createThumbnail(file, objectUrl);
      return { success: true, fileUrl: objectUrl, thumbnailUrl, fileName: file.name, assetType };
    } catch (error) {
      URL.revokeObjectURL(objectUrl);
      throw error;
    }
  }

  window.EPackUploadService = { uploadDesignAsset };
})();
