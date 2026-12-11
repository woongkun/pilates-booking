// 수업권 구매 페이지: 상품 보기 → 토스 결제위젯으로 결제

let me = null;          // 로그인한 사람
let products = [];
let selected = null;    // 고른 상품
let widgets = null;     // 토스 결제위젯
let widgetReady = false;

(async () => {
  me = await requireLogin();
  loadRemaining();
  await loadProducts();
})();

async function loadRemaining() {
  const { data, error } = await sb.rpc("remaining_sessions");
  document.getElementById("remaining").textContent = error ? "-" : data;
}

async function loadProducts() {
  const { data, error } = await sb.from("products")
    .select("*").eq("is_active", true).order("sort_order");
  const list = document.getElementById("product-list");
  if (error) {
    list.innerHTML = `<p class="muted">상품을 불러오지 못했어요: ${esc(errMsg(error))}</p>`;
    return;
  }
  products = data;
  if (!products.length) {
    list.innerHTML = `<p class="muted">지금 판매 중인 상품이 없어요.</p>`;
    return;
  }
  list.innerHTML = products.map((p) => `
    <div class="card product" data-id="${p.id}">
      <span class="check badge badge-dark">선택됨</span>
      <div class="p-name">${esc(p.name)}</div>
      <div class="p-price">${won(p.price)}</div>
      <div class="p-per">${p.sessions}회 · 1회당 ${won(Math.round(p.price / p.sessions))}</div>
    </div>`).join("");

  list.querySelectorAll(".product").forEach((el) => {
    el.onclick = () => selectProduct(Number(el.dataset.id));
  });
}

async function selectProduct(id) {
  selected = products.find((p) => p.id === id);
  document.querySelectorAll(".product").forEach((el) =>
    el.classList.toggle("selected", Number(el.dataset.id) === id));

  document.getElementById("sum-name").textContent = selected.name;
  document.getElementById("sum-sessions").textContent = selected.sessions + "회";
  document.getElementById("sum-price").textContent = won(selected.price);
  const box = document.getElementById("pay-box");
  box.classList.remove("hidden");

  try {
    await setupWidget(selected.price);
  } catch (e) {
    toast("결제창을 불러오지 못했어요: " + errMsg(e), "error");
    return;
  }
  box.scrollIntoView({ behavior: "smooth", block: "start" });
}

// 토스 결제위젯 준비 (처음 한 번만 그리고, 그다음부터는 금액만 바꿔요)
async function setupWidget(amount) {
  if (!widgets) {
    const tossPayments = TossPayments(CFG.TOSS_CLIENT_KEY);
    // customerKey: 회원마다 다른 값 (회원 번호 사용)
    widgets = tossPayments.widgets({ customerKey: me.user.id });
    await widgets.setAmount({ currency: "KRW", value: amount });
    await Promise.all([
      widgets.renderPaymentMethods({ selector: "#payment-method", variantKey: "DEFAULT" }),
      widgets.renderAgreement({ selector: "#agreement", variantKey: "AGREEMENT" }),
    ]);
    widgetReady = true;
    document.getElementById("pay-btn").disabled = false;
  } else {
    await widgets.setAmount({ currency: "KRW", value: amount });
  }
}

document.getElementById("pay-btn").onclick = async () => {
  if (!selected || !widgetReady) return;
  const btn = document.getElementById("pay-btn");
  btn.disabled = true;

  // 1) 수파베이스에 '결제 대기' 주문 만들기 (금액은 DB가 정해요)
  const { data: order, error } = await sb.rpc("create_order", { p_product_id: selected.id });
  if (error) {
    toast(errMsg(error), "error");
    btn.disabled = false;
    return;
  }

  // 2) 토스 결제창 열기 → 끝나면 성공/실패 페이지로 이동해요
  try {
    await widgets.setAmount({ currency: "KRW", value: order.amount });
    await widgets.requestPayment({
      orderId: order.order_id,
      orderName: `${CFG.STUDIO_NAME} ${order.product_name}`,
      successUrl: new URL("payment-success.html", location.href).href,
      failUrl: new URL("payment-fail.html", location.href).href,
      customerEmail: me.user.email,
      customerName: me.profile.name || undefined,
    });
  } catch (e) {
    // 사용자가 결제창을 닫은 경우 등
    if (e && e.code === "USER_CANCEL") toast("결제를 취소했어요.");
    else toast("결제를 진행하지 못했어요: " + errMsg(e), "error");
    btn.disabled = false;
  }
};
