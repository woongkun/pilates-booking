// 내 예약 페이지: 다가오는 수업(취소 가능) + 지난 수업·취소한 수업

let me = null;

(async () => {
  me = await requireLogin();
  load();
})();

async function load() {
  const [bookingsRes, leftRes] = await Promise.all([
    sb.from("bookings").select("id, status, canceled_at, canceled_by, class_slots(starts_at, ends_at)")
      .eq("user_id", me.user.id),
    sb.rpc("remaining_sessions"),
  ]);
  document.getElementById("remaining").textContent = leftRes.error ? "-" : leftRes.data;
  if (bookingsRes.error) {
    document.getElementById("upcoming").innerHTML = `<p class="muted">예약을 불러오지 못했어요: ${esc(errMsg(bookingsRes.error))}</p>`;
    document.getElementById("history").innerHTML = "";
    return;
  }

  const now = new Date();
  const all = (bookingsRes.data || []).filter((b) => b.class_slots);
  const upcoming = all.filter((b) => b.status === "booked" && new Date(b.class_slots.ends_at) > now)
    .sort((a, b) => new Date(a.class_slots.starts_at) - new Date(b.class_slots.starts_at));
  const history = all.filter((b) => !upcoming.includes(b))
    .sort((a, b) => new Date(b.class_slots.starts_at) - new Date(a.class_slots.starts_at));

  // ----- 다가오는 수업 -----
  const box = document.getElementById("upcoming");
  box.innerHTML = upcoming.length ? `
    <ul class="booking-cards">
      ${upcoming.map((b) => {
        const s = b.class_slots;
        const started = new Date(s.starts_at) <= now;
        const today = isTodayKst(s.starts_at);
        return `
        <li class="card booking-card">
          <div>
            <div class="bc-day">${fmtDay(s.starts_at)}${today ? ` <span class="badge badge-accent">오늘</span>` : ""}</div>
            <div class="bc-time">${fmtTime(s.starts_at)}~${fmtTime(s.ends_at)}</div>
            <p class="muted small">${started ? "수업 중이에요." : today ? "오늘 수업이라 취소하면 1회 차감돼요." : "전날까지 취소하면 수업 횟수가 돌아와요."}</p>
          </div>
          ${started ? "" : `<button class="btn btn-ghost" type="button" data-id="${b.id}"
              data-label="${fmtDay(s.starts_at)} ${fmtTime(s.starts_at)}" data-start="${s.starts_at}">예약 취소하기</button>`}
        </li>`;
      }).join("")}
    </ul>` : `<div class="card empty">다가오는 수업이 없어요.<br><a class="btn btn-ghost empty-action" href="schedule.html">수업 예약하러 가기</a></div>`;
  box.querySelectorAll("button[data-id]").forEach((btn) => {
    btn.onclick = async () => {
      if (await cancelMyBooking(Number(btn.dataset.id), btn.dataset.label, btn.dataset.start)) load();
    };
  });

  // ----- 지난 수업 · 취소한 수업 -----
  document.getElementById("history").innerHTML = history.length ? `
    <table class="list">
      <thead><tr><th>수업 날짜</th><th>시간</th><th>상태</th></tr></thead>
      <tbody>
        ${history.map((b) => {
          const s = b.class_slots;
          const badge = b.status === "booked" ? `<span class="badge badge-gray">수업 완료</span>` : bookingBadge(b.status);
          return `
          <tr>
            <td data-label="수업 날짜">${fmtDay(s.starts_at)}</td>
            <td data-label="시간">${fmtTime(s.starts_at)}~${fmtTime(s.ends_at)}</td>
            <td data-label="상태">${badge}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>` : `<div class="card empty">아직 지난 수업이 없어요.</div>`;
}
