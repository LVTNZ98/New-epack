// ============================================================================
// [FEATURE: CHỨC NĂNG TRỢ LÝ AI HYBRID CHATBOT]
// [TECH-SPEC: FAQ script trước, Node /api/chat cho AI thật, fallback khi thiếu đăng nhập/key/quota hoặc provider lỗi.]
// [FILES-SYNC: frontend/js/app.js, frontend/js/apiService.js, frontend/js/config.example.js, backend/src/routes/chat.js (đích)]
// ============================================================================
(function () {
  const DEFAULT_CONFIG = {
    BACKEND_TYPE: 'mock',
    API_BASE_URL: 'http://localhost:5000/api',
    FEATURE_FLAGS: {
      USE_REAL_AUTH_API: false,
      USE_REAL_PRICING_API: false,
      USE_REAL_RFQ_API: false,
      USE_REAL_VOUCHER_API: false,
      USE_REAL_CHAT_API: false,
      USE_REAL_PAYMENT_API: false
    }
  };
  const QUICK_ACTIONS = [
    { label: '🎨 Thiết kế từ đầu', href: 'product-detail.html?id=box-1&studio=1' },
    { label: '📋 Xem mẫu nổi bật', href: 'category.html' }
  ];
  let configPromise;

  const delay = milliseconds => new Promise(resolve => window.setTimeout(resolve, milliseconds));

  function normalize(value) {
    return String(value || '').toLocaleLowerCase('vi')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
  }

  function asksForOrderStatus(message) {
    return /\bdon hang\b|\bma don\b|\bEP-\d{8}-[A-Z0-9]+\b/i.test(normalize(message));
  }

  function asksForCatalog(message) {
    const text = normalize(message);
    if (/\b(cach nhan bao gia|quy trinh|gui yeu cau bao gia)\b/i.test(text)) return false;
    return /\b(bao bi|hop giay|tui giay|tube|nhan in|san pham|chat lieu|quy cach|moq|sku|gia|bao gia|mau nao|loai nao)\b/i
      .test(text);
  }

  function faqAnswer(message) {
    const text = normalize(message);
    if (/ma giam gia|ma uu dai|voucher|giam gia/.test(text)) {
      return 'E-PACK có các voucher ưu đãi tùy điều kiện như khách hàng mới, đơn hàng số lượng lớn hoặc đặt lại. Bạn có thể xem mã đang khả dụng trên trang chủ và nhập tại giỏ hàng; hãy bấm “Yêu cầu báo giá” để xưởng xác nhận giá chính xác.';
    }
    if (/bao gia|nhan gia|quy trinh|gui yeu cau|yeu cau bao gia/.test(text)) {
      return 'Bạn chọn mẫu hoặc thiết kế từ đầu, nhập kích thước, chất liệu và số lượng rồi bấm “Yêu cầu báo giá”. Xưởng đối tác sẽ gửi báo giá để bạn so sánh và chốt; giá chính xác do xưởng xác nhận.';
    }
    if (/logo|png|svg|tai len/.test(text)) {
      return 'Trong trang cấu hình, chọn “Tải logo doanh nghiệp lên” và dùng tệp PNG hoặc SVG để xem trước trên thiết kế 2D/3D. Hoàn tất quy cách rồi bấm “Yêu cầu báo giá” để xưởng xác nhận.';
    }
    if (/tube|ong giay/.test(text)) {
      return 'Tube giấy phù hợp trà, mỹ phẩm và quà tặng; có thể tùy chỉnh đường kính, chiều cao, giấy Kraft hoặc Ivory và kiểu nắp. Hãy cấu hình mẫu rồi bấm “Yêu cầu báo giá” để nhận giá từ xưởng.';
    }
    if (/tui giay|tui/.test(text)) {
      return 'Túi giấy có thể tùy chỉnh kích thước, kiểu quai, giấy Kraft hoặc Couche và gia công bề mặt. Chọn mẫu phù hợp, sau đó bấm “Yêu cầu báo giá” để xưởng báo giá chính xác.';
    }
    if (/nhan in|decal|tem nhan/.test(text)) {
      return 'Nhãn in có các lựa chọn như decal cuộn, tem rời và giấy vỡ, phù hợp nhiều nhu cầu đóng gói. Nhập quy cách và số lượng rồi bấm “Yêu cầu báo giá” để xưởng xác nhận giá.';
    }
    if (/hop giay|hop/.test(text)) {
      return 'Hộp giấy có các kiểu nắp gài, âm dương, bao diêm và quai xách; có thể chọn giấy, kích thước và gia công. Hãy thiết kế mẫu rồi bấm “Yêu cầu báo giá” để xưởng xác nhận giá.';
    }
    if (/chat lieu|kraft|ivory|couche|carton/.test(text)) {
      return 'Kraft có sắc nâu mộc, Ivory có bề mặt trắng mịn và Couche phù hợp in màu; lựa chọn tùy vào sản phẩm và nhận diện thương hiệu. Bạn có thể thử trên bản xem trước 2D/3D rồi bấm “Yêu cầu báo giá” để xưởng tư vấn chính xác.';
    }
    return null;
  }

  function fallback(reason) {
    if (reason) console.warn('E-PACK chat: chuyển sang trả lời dự phòng.', reason);
    const reasonText = String(reason?.message || '');
    const reply = reason?.name === 'AbortError'
      ? 'Yêu cầu tư vấn đã quá thời gian chờ. Lượt gọi có thể đã được tính; vui lòng kiểm tra hạn mức hoặc liên hệ contact@epack.vn.'
      : /401|đăng nhập|phiên đăng nhập/i.test(reasonText)
        ? 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại rồi thử tra cứu đơn hàng.'
        : /403|không có quyền/i.test(reasonText)
          ? 'Tài khoản hiện tại không có quyền dùng chức năng này. Vui lòng đăng nhập bằng tài khoản khách hàng hoặc xưởng.'
          : reason
            ? 'Trợ lý AI đang gặp sự cố khi kết nối. Vui lòng thử lại sau hoặc liên hệ contact@epack.vn.'
            : 'Mình có thể tư vấn bao bì và cấu hình trên E-PACK. Hiện chưa kết nối được trợ lý AI; hãy xem mẫu hoặc bắt đầu thiết kế, sau đó bấm “Yêu cầu báo giá” để xưởng đối tác tư vấn chính xác.';
    return {
      reply,
      actions: QUICK_ACTIONS,
      source: 'fallback'
    };
  }

  async function getConfig() {
    if (!configPromise) {
      configPromise = (async() => {
        const configUrl = new URL('js/config.js', document.baseURI);
        const probe = await fetch(configUrl, { method: 'HEAD', cache: 'no-store' });
        if (probe.status === 404) return DEFAULT_CONFIG;
        if (!probe.ok && probe.status !== 405) throw new Error(`Không thể đọc js/config.js (HTTP ${probe.status}).`);
        const module = await import(configUrl.href);
        const appConfig = module.APP_CONFIG || {};
        return {
          ...DEFAULT_CONFIG,
          ...appConfig,
          FEATURE_FLAGS: { ...DEFAULT_CONFIG.FEATURE_FLAGS, ...(appConfig.FEATURE_FLAGS || {}) }
        };
      })().catch(error => {
        console.info('E-PACK: js/config.js chưa khả dụng; dùng chế độ Script + Fallback.', error);
        return DEFAULT_CONFIG;
      });
    }
    return configPromise;
  }

  function recentHistory(history) {
    return (Array.isArray(history) ? history : [])
      .filter(item => ['user', 'assistant'].includes(item.role) && typeof item.text === 'string')
      .slice(-4);
  }

  function safeActions(actions) {
    if (!Array.isArray(actions)) return QUICK_ACTIONS;
    const safe = actions.flatMap(action => {
      if (!action || typeof action.label !== 'string' || typeof action.href !== 'string') return [];
      if (action.href === 'mailto:contact@epack.vn') {
        return [{ label: action.label, href: action.href }];
      }
      try {
        const url = new URL(action.href, document.baseURI);
        if (url.origin !== location.origin) return [];
        return [{ label: action.label, href: url.href }];
      } catch {
        return [];
      }
    }).slice(0, 3);
    return safe.length ? safe : QUICK_ACTIONS;
  }

  function validateReply(reply) {
    const text = String(reply || '').trim();
    if (!text || /(pacdora|canva|https?:\/\/|www\.)/i.test(text)) {
      throw new Error('Phản hồi không đạt chính sách nội dung E-PACK.');
    }
    return (text.match(/[^.!?]+[.!?]?/g) || [text]).slice(0, 4).join(' ').trim();
  }

  async function withTimeout(operation) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 50000);
    try {
      return await operation(controller.signal);
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  async function requestBackend(message, history, config, signal, includeOrderStatus) {
    if (!window.EPackApiService?.sendChatMessage) throw new Error('API service chưa sẵn sàng.');
    const requestHistory = recentHistory(history).map(item => ({
      role: item.role,
      content: item.text
    }));
    const result = await window.EPackApiService.sendChatMessage(
      message, requestHistory, config.API_BASE_URL, signal, includeOrderStatus
    );
    if (result.consentRequired) {
      return {
        reply: 'Cần có sự đồng ý của bạn trước khi trợ lý kiểm tra trạng thái đơn hàng.',
        actions: [],
        source: 'backend'
      };
    }
    return {
      reply: validateReply(result.reply),
      actions: safeActions(result.actions),
      quota: result.quota,
      model: result.model,
      source: 'backend'
    };
  }

  async function sendMessage(message, history = [], options = {}) {
    const question = String(message || '').trim();
    if (!question) return fallback(new Error('Tin nhắn đang trống.'));
    const orderStatusQuestion = asksForOrderStatus(question);
    const catalogQuestion = asksForCatalog(question);
    const scriptedAnswer = faqAnswer(question);
    const config = await getConfig();
    const usesRealChatApi = config.BACKEND_TYPE === 'node'
      && config.FEATURE_FLAGS?.USE_REAL_CHAT_API === true;
    const hasSession = Boolean(window.EPackMockDb?.getAccessToken?.());
    if (scriptedAnswer && (!catalogQuestion || !usesRealChatApi || !hasSession) && !orderStatusQuestion) {
      await delay(450);
      return { reply: scriptedAnswer, actions: QUICK_ACTIONS, source: 'faq' };
    }
    if (orderStatusQuestion && !options.includeOrderStatus) {
      return {
        reply: 'Bạn chưa cho phép trợ lý kiểm tra trạng thái đơn hàng. Không có thông tin đơn hàng nào được gửi đi.',
        actions: QUICK_ACTIONS,
        source: 'consent'
      };
    }
    if ((catalogQuestion || orderStatusQuestion) && !hasSession) {
      return {
        reply: 'Để dùng tư vấn AI theo catalog hoặc kiểm tra đơn hàng, vui lòng đăng nhập trước. Bạn vẫn có thể xem mẫu và gửi yêu cầu báo giá.',
        actions: QUICK_ACTIONS,
        source: 'login-required'
      };
    }
    try {
      if (usesRealChatApi) {
        return await withTimeout(signal => requestBackend(
          question, history, config, signal, options.includeOrderStatus === true
        ));
      }
      if (scriptedAnswer) return { reply: scriptedAnswer, actions: QUICK_ACTIONS, source: 'faq' };
      return fallback();
    } catch (error) {
      return fallback(error);
    }
  }

  window.EPackChatService = { sendMessage, asksForOrderStatus };
})();
