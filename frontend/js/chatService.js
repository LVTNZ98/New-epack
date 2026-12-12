(function () {
  const DEFAULT_CONFIG = {
    USE_ASPNET_BACKEND: false,
    ASPNET_API_URL: 'https://localhost:7001/api',
    DEMO_AI_API_KEY: '',
    GEMINI_MODEL: 'gemini-3.8-flash'
  };
  const SYSTEM_PROMPT = [
    'Chỉ tư vấn 4 dòng sản phẩm của E-PACK (Hộp giấy, Túi giấy, Tube giấy, Nhãn in), chất liệu giấy, gia công và tính năng thiết kế 2D/3D trên E-PACK.',
    'Cấm tuyệt đối nhắc tên, so sánh hay gợi ý bất kỳ website/công cụ bên ngoài nào khác (không nhắc Pacdora, Canva, hay sàn in ấn ngoài).',
    'Trả lời ngắn gọn tối đa 3–4 câu tiếng Việt, luôn hướng khách bấm "Yêu cầu báo giá" để xưởng đối tác báo giá chính xác.'
  ].join('\n');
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
    return {
      reply: 'Mình có thể tư vấn bao bì và cấu hình trên E-PACK. Hiện chưa kết nối được trợ lý AI; hãy xem mẫu hoặc bắt đầu thiết kế, sau đó bấm “Yêu cầu báo giá” để xưởng đối tác tư vấn chính xác.',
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
        return { ...DEFAULT_CONFIG, ...(module.APP_CONFIG || {}) };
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
    const timeoutId = window.setTimeout(() => controller.abort(), 6000);
    try {
      return await operation(controller.signal);
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  async function requestGemini(message, history, config, signal) {
    const contents = recentHistory(history).map(item => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.text }]
    }));
    contents.push({ role: 'user', parts: [{ text: message }] });
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.GEMINI_MODEL || DEFAULT_CONFIG.GEMINI_MODEL)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.DEMO_AI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: { temperature: 0.2 }
      }),
      signal
    });
    if (!response.ok) throw new Error(`Gemini API trả về HTTP ${response.status}.`);
    const result = await response.json();
    const reply = result.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('').trim();
    return { reply: validateReply(reply), actions: QUICK_ACTIONS, source: 'ai' };
  }

  async function requestBackend(message, history, config, signal) {
    if (!window.EPackApiService?.sendChatMessage) throw new Error('API service chưa sẵn sàng.');
    const requestHistory = recentHistory(history).map(item => ({
      role: item.role,
      content: item.text
    }));
    const result = await window.EPackApiService.sendChatMessage(message, requestHistory, config.ASPNET_API_URL, signal);
    return { reply: validateReply(result.reply), actions: safeActions(result.actions), source: 'backend' };
  }

  async function sendMessage(message, history = []) {
    const question = String(message || '').trim();
    if (!question) return fallback(new Error('Tin nhắn đang trống.'));
    const scriptedAnswer = faqAnswer(question);
    if (scriptedAnswer) {
      await delay(450);
      return { reply: scriptedAnswer, actions: QUICK_ACTIONS, source: 'faq' };
    }

    const config = await getConfig();
    try {
      if (config.USE_ASPNET_BACKEND === true) {
        return await withTimeout(signal => requestBackend(question, history, config, signal));
      }
      const demoApiKey = typeof config.DEMO_AI_API_KEY === 'string' ? config.DEMO_AI_API_KEY.trim() : '';
      if (demoApiKey && demoApiKey !== 'YOUR_API_KEY_HERE') {
        return await withTimeout(signal => requestGemini(question, history, { ...config, DEMO_AI_API_KEY: demoApiKey }, signal));
      }
      return fallback();
    } catch (error) {
      return fallback(error);
    }
  }

  window.EPackChatService = { sendMessage };
})();
