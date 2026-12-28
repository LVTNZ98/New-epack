const mammoth = require('mammoth');
const sanitizeHtml = require('sanitize-html');
const yauzl = require('yauzl');

const MAX_DOCUMENT_SIZE = 5 * 1024 * 1024;
const MAX_UNCOMPRESSED_SIZE = 20 * 1024 * 1024;
const MAX_ENTRIES = 2000;

function documentError(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function inspectArchive(buffer) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true }, (error, zip) => {
      if (error) return reject(documentError('Tệp Word không hợp lệ hoặc bị hỏng.'));
      let total = 0;
      let count = 0;
      const names = new Set();
      const fail = message => {
        zip.close();
        reject(documentError(message));
      };
      zip.on('error', () => fail('Tệp Word không hợp lệ hoặc bị hỏng.'));
      zip.on('entry', entry => {
        count += 1;
        total += entry.uncompressedSize;
        if (names.has(entry.fileName) || (entry.generalPurposeBitFlag & 1)) {
          return fail('Tệp Word chứa mục trùng lặp hoặc được mã hóa.');
        }
        names.add(entry.fileName);
        if (count > MAX_ENTRIES || total > MAX_UNCOMPRESSED_SIZE) {
          return fail('Nội dung giải nén của tệp Word quá lớn.');
        }
        if (entry.fileName.toLowerCase().endsWith('vbaproject.bin')) {
          return fail('Không chấp nhận tài liệu chứa macro.');
        }
        zip.readEntry();
      });
      zip.on('end', () => {
        if (!names.has('[Content_Types].xml') || !names.has('word/document.xml')) {
          return reject(documentError('Tệp không phải tài liệu DOCX hợp lệ.'));
        }
        resolve();
      });
      zip.readEntry();
    });
  });
}

function sanitizePolicyHtml(html) {
  return sanitizeHtml(html, {
    allowedTags: ['p', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em',
      'b', 'i', 'u', 's', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot',
      'tr', 'th', 'td', 'blockquote', 'a', 'img', 'sup', 'sub', 'hr'],
    allowedAttributes: { a: ['href'], img: ['src', 'alt'], td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['data'] },
    allowProtocolRelative: false,
    exclusiveFilter(frame) {
      return frame.tag === 'img' && !/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(frame.attribs.src || '');
    }
  });
}

async function convertPolicyDocument(file) {
  if (!file || !/\.docx$/i.test(file.originalname || '')
      || !Buffer.isBuffer(file.buffer) || !file.buffer.length || file.buffer.length > MAX_DOCUMENT_SIZE) {
    throw documentError('Vui lòng chọn tệp .docx hợp lệ, tối đa 5 MB.');
  }
  await inspectArchive(file.buffer);
  let htmlResult;
  let textResult;
  try {
    [htmlResult, textResult] = await Promise.all([
      mammoth.convertToHtml({ buffer: file.buffer }, {
        convertImage: mammoth.images.imgElement(async image => {
          const bytes = await image.read();
          const type = image.contentType;
          const valid = (type === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
            || (type === 'image/jpeg' && bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex')))
            || (type === 'image/gif' && /^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6)))
            || (type === 'image/webp' && bytes.toString('ascii', 0, 4) === 'RIFF'
              && bytes.toString('ascii', 8, 12) === 'WEBP');
          if (!valid) throw new Error('Ảnh trong tài liệu không thuộc định dạng PNG, JPEG, GIF hoặc WebP hợp lệ.');
          return { src: `data:${type};base64,${bytes.toString('base64')}` };
        })
      }),
      mammoth.extractRawText({ buffer: file.buffer })
    ]);
  } catch {
    throw documentError('Không thể đọc nội dung tệp DOCX.');
  }
  if (htmlResult.messages.some(message => message.type === 'error')) {
    throw documentError('Không thể chuyển đổi đầy đủ tài liệu hoặc ảnh trong tài liệu.');
  }
  const content = textResult.value.trim();
  const contentHtml = sanitizePolicyHtml(htmlResult.value);
  if (!content || !contentHtml) throw documentError('Tệp Word không có nội dung văn bản.');
  if (content.length > 200000 || contentHtml.length > 10 * 1024 * 1024) {
    throw documentError('Nội dung chính sách sau chuyển đổi quá lớn.');
  }
  return {
    content,
    contentHtml,
    warnings: [...new Set(htmlResult.messages.map(message => message.message))]
  };
}

module.exports = { convertPolicyDocument, sanitizePolicyHtml, MAX_DOCUMENT_SIZE };
