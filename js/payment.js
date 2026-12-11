// 결제 성공 페이지: 토스가 돌려준 정보로 '결제 마무리'를 요청해요
// 주소 예: payment-success.html?paymentKey=...&orderId=...&amount=...

(async () => {
  await requireLogin();
  const q = new URLSearchParams(location.search);
  const paymentKey = q.get("paymentKey");
  const orderId = q.get("orderId");
  const amount = Number(q.get("amount"));
  const box = document.getElementById("result");

  if (q.get("done")) {
    // 이미 결제가 끝난 뒤 새로고침한 경우
    box.innerHTML = `
      <h1>결제가 이미 완료되었어요</h1>
      <a class="btn btn-block" href="schedule.html">수업 예약하러 가기</a>
      <p><a href="my-payments.html">결제 내역 보기</a></p>`;
    return;
  }
  if (!paymentKey || !orderId || !amount) {
    return showFail("결제 정보가 없어요. 결제를 다시 시도해 주세요.");
  }

  // 수파베이스의 작은 서버(confirm-payment)에게 결제 마무리 요청
  const { data, error } = await sb.functions.invoke("confirm-payment", {
    body: { paymentKey, orderId, amount },
  });

  if (error) {
    // 서버가 보낸 이유를 꺼내서 보여줘요
    let reason = errMsg(error);
    try {
      const body = await error.context.json();
      if (body && body.message) reason = body.message;
    } catch (_) { /* 무시 */ }
    return showFail(reason);
  }

  const order = data.order;
  box.innerHTML = `
    <h1>결제가 완료되었어요!</h1>
    <div style="text-align:left;margin:20px 0">
      <div class="summary-row"><span>상품</span><span>${esc(order.product_name)}</span></div>
      <div class="summary-row"><span>수업 횟수</span><span>${order.sessions}회</span></div>
      <div class="summary-row total"><span>결제 금액</span><span>${won(order.amount)}</span></div>
    </div>
    <a class="btn btn-block" href="schedule.html">수업 예약하러 가기</a>
    <p><a href="my-payments.html">결제 내역 보기</a></p>`;
  // 새로고침해도 다시 요청하지 않도록 주소 정리
  history.replaceState(null, "", "payment-success.html?done=1");

  function showFail(reason) {
    box.innerHTML = `
      <h1>결제를 완료하지 못했어요</h1>
      <p class="muted">${esc(reason)}</p>
      <a class="btn" href="products.html">다시 결제하기</a>`;
  }
})();
