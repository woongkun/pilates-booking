// 내 결제 내역 페이지: 알림 + 내 결제 기록 + 내 예약 목록
// (보안 규칙 덕분에 내 기록만 받아와져요)

(async () => {
  const me = await requireLogin();

  const [ordersRes, bookingsRes, noticesRes, leftRes] = await Promise.all([
    sb.from("orders").select("*").eq("user_id", me.user.id)
      .neq("status", "pending").order("created_at", { ascending: false }),
    sb.from("bookings").select("id, status, created_at, canceled_at, class_slots(starts_at, ends_at)")
      .eq("user_id", me.user.id).order("created_at", { ascending: false }),
    sb.from("notifications").select("id, message, created_at, read_at")
      .order("created_at", { ascending: false }).limit(30),
    sb.rpc("remaining_sessions"),
  ]);

  // ----- 알림 -----
  const notices = noticesRes.data || [];
  document.getElementById("notice-list").innerHTML = notices.length ? `
    <ul class="notice-list">
      ${notices.map((n) => `
        <li class="notice">
          <p>${n.read_at ? "" : `<span class="badge badge-accent">새 알림</span> `}${esc(n.message)}</p>
          <span class="muted small">${fmtDateTime(n.created_at)}</span>
        </li>`).join("")}
    </ul>` : `<div class="card empty">아직 알림이 없어요.</div>`;
  if (notices.some((n) => !n.read_at)) {
    await sb.rpc("mark_notifications_read");   // 이 페이지에서 봤으니 읽음으로 표시
    updateNoticeCount();
  }
  if (location.hash === "#notices") document.getElementById("notices").scrollIntoView();

  // ----- 결제 내역 -----
  const orders = ordersRes.data || [];
  const paid = orders.filter((o) => o.status === "paid");
  document.getElementById("st-amount").textContent = won(paid.reduce((n, o) => n + o.amount, 0));
  document.getElementById("st-bought").textContent = paid.reduce((n, o) => n + o.sessions, 0) + "회";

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
    </table>` : `<div class="card empty">아직 결제 내역이 없어요.<br><a href="products.html">수업권 구매하러 가기</a></div>`;

  // ----- 예약 -----
  const bookings = (bookingsRes.data || []).filter((b) => b.class_slots)
    .sort((a, b) => new Date(b.class_slots.starts_at) - new Date(a.class_slots.starts_at));
  const used = bookings.filter((b) => b.status === "booked" || b.status === "late_canceled").length;
  document.getElementById("st-used").textContent = used + "회";
  // 남은 횟수는 DB 함수가 계산한 값을 그대로 보여 줘요
  document.getElementById("st-left").textContent = leftRes.error ? "-" : leftRes.data + "회";

  const now = new Date();
  document.getElementById("bookings").innerHTML = bookings.length ? `
    <table class="list">
      <thead><tr><th>수업 날짜</th><th>시간</th><th>상태</th></tr></thead>
      <tbody>
        ${bookings.map((b) => {
          const s = b.class_slots;
          const badge = b.status === "booked" && new Date(s.ends_at) < now
            ? `<span class="badge badge-gray">수업 완료</span>` : bookingBadge(b.status);
          return `
          <tr>
            <td data-label="수업 날짜">${fmtDay(s.starts_at)}</td>
            <td data-label="시간">${fmtTime(s.starts_at)}~${fmtTime(s.ends_at)}</td>
            <td data-label="상태">${badge}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>` : `<div class="card empty">아직 예약한 수업이 없어요.<br><a href="schedule.html">수업 예약하러 가기</a></div>`;
})();
