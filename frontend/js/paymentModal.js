// ============================================================================
// [FEATURE: VNPAY DEMO PAYMENT]
// [TECH-SPEC: Local demo only; this modal does not contact the VNPay gateway.]
// [FILES-SYNC: frontend/checkout.html, frontend/js/businessRules/paymentRules.js, backend/src/routes/payments.js]
// ============================================================================
(function () {
  let dialog;

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[character]));
  }

  function ensureDialog() {
    if (dialog) return dialog;
    const style = document.createElement('style');
    style.textContent = `
      .ep-payment-dialog{width:min(440px,calc(100% - 32px));border:0;border-radius:18px;padding:0;color:var(--color-text-main,#1F2937);box-shadow:0 24px 70px #0004}
      .ep-payment-dialog::backdrop{background:#10231bcc}
      .ep-payment-content{padding:24px;text-align:center}
      .ep-payment-brand{margin:-24px -24px 20px;padding:16px;background:#005BAA;color:#fff;font-size:18px;font-weight:700}
      .ep-payment-actions{display:grid;gap:8px;margin-top:18px}
      .ep-payment-actions button{min-height:44px;border:0;border-radius:9px;padding:10px 14px;font:600 14px var(--font-family-base,Inter,sans-serif);cursor:pointer}
      .ep-payment-success{background:#1B4332;color:white}
      .ep-payment-failure{background:#fff;color:#B42318;border:1px solid #DC2626!important}
      .ep-payment-message{min-height:22px;color:#B42318}
    `;
    document.head.append(style);
    dialog = document.createElement('dialog');
    dialog.className = 'ep-payment-dialog';
    dialog.setAttribute('aria-labelledby', 'epPaymentTitle');
    document.body.append(dialog);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      finish(false);
    });
    return dialog;
  }

  function finish(success) {
    if (!dialog || !dialog._paymentRequest || dialog._isProcessing) return;
    dialog._isProcessing = true;
    const request = dialog._paymentRequest;
    window.EPackBusinessRules.payment.confirmDemoPayment(request.transactionRef, success)
      .then(result => {
        dialog.querySelector('.ep-payment-message').textContent = result.message;
        window.dispatchEvent(new CustomEvent('epack:payment-change', { detail: result }));
        window.setTimeout(() => {
          if (dialog.open) dialog.close();
          dialog._resolvePayment?.(result);
          dialog._paymentRequest = null;
          dialog._isProcessing = false;
        }, 700);
      })
      .catch(error => {
        dialog.querySelector('.ep-payment-message').textContent = error.message || 'Không thể xác nhận giao dịch demo.';
        dialog._isProcessing = false;
      });
  }

  function open(paymentRequest) {
    const modal = ensureDialog();
    if (modal.open) modal.close();
    modal._paymentRequest = paymentRequest;
    modal._isProcessing = false;
    modal.innerHTML = `
      <div class="ep-payment-content">
        <div class="ep-payment-brand">VNPay · Demo mode</div>
        <h2 id="epPaymentTitle" style="margin:0 0 6px">Thanh toán mô phỏng</h2>
        <p class="muted small">Chưa cấu hình VNPay. Thao tác này không mở cổng thanh toán và không phát sinh giao dịch thật.</p>
        <p><strong>Số tiền:</strong> ${Number(paymentRequest.amount).toLocaleString('vi-VN')}đ</p>
        <p class="small"><strong>Mã giao dịch:</strong><br><span>${escapeHtml(paymentRequest.transactionRef)}</span></p>
        <p class="ep-payment-message" role="status"></p>
        <div class="ep-payment-actions">
          <button type="button" class="ep-payment-success">✓ Giả lập thanh toán thành công</button>
          <button type="button" class="ep-payment-failure">✕ Giả lập hủy / thất bại</button>
        </div>
      </div>`;
    modal.querySelector('.ep-payment-success').addEventListener('click', () => finish(true));
    modal.querySelector('.ep-payment-failure').addEventListener('click', () => finish(false));
    modal.showModal();
    return new Promise(resolve => { modal._resolvePayment = resolve; });
  }

  window.EPackPaymentModal = { open };
})();
