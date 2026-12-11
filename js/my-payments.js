// 내 결제 내역 페이지: 숫자 요약 + 내 결제 기록
// (보안 규칙 덕분에 내 기록만 받아와져요. 예약은 내 예약 페이지, 알림은 알림 페이지에서 봐요)

(async () => {
  const me = await requireLogin();

  const [ordersRes, usedRes, leftRes] = await Promise.all([
    sb.from("orders").select("*").eq("user_id", me.user.id)
      .neq("status", "pending").order("created_at", { ascending: false }),
    sb.from("bookings").select("id", { count: "exact", head: true })
      .eq("user_id", me.user.id).in("status", ["booked", "late_canceled"]),
    sb.rpc("remaining_sessions"),
  ]);

  const orders = ordersRes.data || [];
  const paid = orders.filter((o) => o.status === "paid");
  document.getElementById("st-amount").textContent = won(paid.reduce((n, o) => n + o.amount, 0));
  document.getElementById("st-bought").textContent = paid.reduce((n, o) => n + o.sessions, 0) + "회";
  document.getElementById("st-used").textContent = usedRes.error ? "-" : (usedRes.count || 0) + "회";
  // 남은 횟수는 DB 함수가 계산한 값을 그대로 보여 줘요
  document.getElementById("st-left").textContent = leftRes.error ? "-" : leftRes.data + "회";

  document.getElementById("orders").innerHTML = orders.length ? `
    <table class="list">
      <thead><tr><th>결제일</th><th>상품</th><th>횟수</th><th>금액</th><th>결제수단</th><th>상태</th></tr></thead>
      <tbody>
        ${orders.map((o) => `
          <tr>
            <td data-label="결제일">${fmtDateTime(o.paid_at || o.created_at)}</td>
            <td data-label="상품">${esc(o.product_name)}</td>
            <td data-label="횟수">${o.sessions}회</td>
            <td data-label="금액"><b>${won(o.amount)}</b></td>
            <td data-label="결제수단">${esc(o.method || "-")}</td>
            <td data-label="상태">${orderBadge(o.status)}</td>
          </tr>`).join("")}
      </tbody>
    </table>` : `<div class="card empty">아직 결제 내역이 없어요.<br><a class="btn btn-ghost empty-action" href="products.html">수업권 구매하러 가기</a></div>`;
})();
