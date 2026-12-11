// 알림 페이지: 푸시 알림 켜기/끄기 + 공지사항 + 내 알림(예약 취소·변경 안내)

(async () => {
  const me = await requireLogin();
  const [annRes, noticeRes, countRes] = await Promise.all([
    sb.from("announcements").select("id, title, body, pinned, created_at")
      .order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(50),
    sb.from("notifications").select("id, message, created_at, read_at")
      .order("created_at", { ascending: false }).limit(30),
    sb.from("profiles").select("notices_seen_at, created_at").eq("id", me.user.id).single(),
  ]);

  // ----- 공지사항 -----
  const seen = countRes.data ? new Date(countRes.data.notices_seen_at || countRes.data.created_at) : new Date();
  const anns = annRes.data || [];
  document.getElementById("announcement-list").innerHTML = annRes.error
    ? `<p class="muted">공지사항을 불러오지 못했어요: ${esc(errMsg(annRes.error))}</p>`
    : anns.length ? `
    <ul class="announce-list">
      ${anns.map((a, i) => `
        <li class="announce">
          <details ${i === 0 ? "open" : ""}>
            <summary>
              <span class="announce-title">
                ${a.pinned ? `<span class="badge badge-dark">고정</span> ` : ""}${new Date(a.created_at) > seen ? `<span class="badge badge-accent">새 공지</span> ` : ""}${esc(a.title)}
              </span>
              <span class="muted small">${fmtDay(a.created_at)}</span>
            </summary>
            <div class="announce-body">${esc(a.body).replace(/\n/g, "<br>") || `<span class="muted">내용 없음</span>`}</div>
          </details>
        </li>`).join("")}
    </ul>` : `<div class="card empty">아직 공지사항이 없어요.</div>`;

  // ----- 내 알림 -----
  const notices = noticeRes.data || [];
  document.getElementById("notice-list").innerHTML = notices.length ? `
    <ul class="notice-list">
      ${notices.map((n) => `
        <li class="notice">
          <p>${n.read_at ? "" : `<span class="badge badge-accent">새 알림</span> `}${esc(n.message)}</p>
          <span class="muted small">${fmtDateTime(n.created_at)}</span>
        </li>`).join("")}
    </ul>` : `<div class="card empty">아직 알림이 없어요.</div>`;

  // 이 페이지에서 봤으니 읽음으로 표시
  await sb.rpc("mark_notifications_read");
  updateNoticeCount();
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();

  setupPushBox();
})();

// ----- 푸시 알림 켜기/끄기 -----
const PUSH_MSG = {
  off: "새 공지가 올라오거나 스튜디오에서 예약을 취소·변경하면 이 기기로 알려 드려요.",
  on: "이 기기로 푸시 알림을 받고 있어요.",
  denied: "알림이 막혀 있어요. 브라우저(또는 휴대폰) 설정에서 이 사이트의 알림을 허용해 주세요.",
  "ios-browser": "아이폰은 홈 화면에 추가한 앱에서 푸시 알림을 켤 수 있어요. 공유 버튼을 누른 뒤 '홈 화면에 추가'를 골라 주세요.",
};

async function setupPushBox() {
  const box = document.getElementById("push-box");
  const btn = document.getElementById("push-btn");
  const msg = document.getElementById("push-msg");
  const render = async () => {
    const state = await pushState();
    if (state === "unsupported") { box.hidden = true; return; }
    box.hidden = false;
    msg.textContent = PUSH_MSG[state];
    btn.hidden = !(state === "on" || state === "off");
    btn.textContent = state === "on" ? "푸시 알림 끄기" : "푸시 알림 켜기";
    btn.className = state === "on" ? "btn btn-ghost" : "btn";
    btn.dataset.state = state;
  };
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      if (btn.dataset.state === "on") await disablePush(); else await enablePush();
    } catch (e) {
      toast("푸시 알림을 바꾸지 못했어요: " + errMsg(e), "error");
    }
    btn.disabled = false;
    render();
  };
  render();
}
