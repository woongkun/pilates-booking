// 수업 예약 페이지: 달력에서 날짜를 고르면 그날의 수업 시간이 나와요 (네이버 예약처럼)
// - 예약할 수 있는 날: 흰 칸 (누를 수 있음)
// - 예약할 수 없는 날: 흐린 칸 (지난 날, 수업이 없는 날, 예약이 모두 찬 날)

let me = null;
let remaining = 0;
const thisMonth = firstOfMonth(new Date());
let month = thisMonth;      // 지금 보고 있는 달 (1일 0시)
let byDay = {};             // "2026-12-15" → 그날 수업 시간 목록
let selected = null;        // 고른 날짜 "2026-12-15"

function firstOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function dayKey(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

(async () => {
  me = await requireLogin();
  document.getElementById("prev-month").onclick = () => moveMonth(-1);
  document.getElementById("next-month").onclick = () => moveMonth(1);
  load();
})();

function moveMonth(n) {
  month = new Date(month.getFullYear(), month.getMonth() + n, 1);
  selected = null;
  load();
}

async function loadRemaining() {
  const { data, error } = await sb.rpc("remaining_sessions");
  remaining = error ? 0 : data;
  document.getElementById("remaining").textContent = error ? "-" : remaining;
  document.getElementById("buy-link").className =
    remaining > 0 ? "btn btn-ghost" : "btn"; // 0회면 구매 버튼을 눈에 띄게
}

async function load() {
  const y = month.getFullYear(), m = month.getMonth();
  document.getElementById("cal-title").textContent = `${y}년 ${m + 1}월`;
  document.getElementById("prev-month").disabled = month <= thisMonth; // 지난 달로는 못 가게

  await loadRemaining();
  const { data, error } = await sb.rpc("get_schedule", {
    p_from: month.toISOString(), p_to: new Date(y, m + 1, 1).toISOString(),
  });
  if (error) {
    document.getElementById("calendar").innerHTML =
      `<p class="muted">일정을 불러오지 못했어요: ${esc(errMsg(error))}</p>`;
    return;
  }
  byDay = {};
  for (const s of data) (byDay[kstDate(s.starts_at)] ||= []).push(s);

  // 고른 날짜가 없거나 예약할 수 없는 날이면 → 이 달에서 처음으로 예약 가능한 날을 골라 둠
  if (!selected || !dayInfo(selected).open) {
    const days = new Date(y, m + 1, 0).getDate();
    selected = null;
    for (let d = 1; d <= days; d++) {
      const key = dayKey(y, m, d);
      if (dayInfo(key).open) { selected = key; break; }
    }
  }
  renderCalendar();
  renderSlots();
}

// 그날의 상태: open(누를 수 있음), label(칸 아래 작은 글씨)
function dayInfo(key) {
  const now = new Date();
  const future = (byDay[key] || []).filter((s) => new Date(s.starts_at) > now);
  const free = future.filter((s) => !s.is_booked);
  const mine = future.filter((s) => s.is_mine);
  const open = free.length > 0 || mine.length > 0;
  let label = "";
  if (mine.length) label = "내 예약";
  else if (future.length && !free.length) label = "마감";
  return { open, label, future };
}

function renderCalendar() {
  const y = month.getFullYear(), m = month.getMonth();
  const firstDow = new Date(y, m, 1).getDay();       // 1일이 무슨 요일인지 (일=0)
  const days = new Date(y, m + 1, 0).getDate();
  const todayKey = kstDate(new Date());
  const week = ["일", "월", "화", "수", "목", "금", "토"];

  let html = week.map((w, i) => `<div class="cal-week${i === 0 ? " sun" : ""}">${w}</div>`).join("");
  for (let i = 0; i < firstDow; i++) html += `<div class="cal-day blank" aria-hidden="true"></div>`;
  for (let d = 1; d <= days; d++) {
    const key = dayKey(y, m, d);
    const info = dayInfo(key);
    const dow = (firstDow + d - 1) % 7;
    const cls = ["cal-day", info.open ? "open" : "", key === selected ? "selected" : "",
      key === todayKey ? "today" : "", dow === 0 ? "sun" : "", info.label === "내 예약" ? "has-mine" : ""].join(" ");
    const state = info.open ? (info.label || "예약 가능") : (info.label || "예약 불가");
    html += `<button class="${cls}" data-day="${key}" ${info.open ? "" : "disabled"}
      aria-pressed="${key === selected}" aria-label="${m + 1}월 ${d}일 ${state}${key === todayKey ? ", 오늘" : ""}">
      <span class="d-num">${d}</span><span class="d-state">${info.label}</span></button>`;
  }
  const grid = document.getElementById("calendar");
  grid.innerHTML = html;
  grid.querySelectorAll(".cal-day.open").forEach((el) => (el.onclick = () => {
    selected = el.dataset.day;
    renderCalendar();
    renderSlots();
    // 휴대폰에서는 달력 아래 시간 목록이 보이도록 살짝 내려 줘요
    if (window.innerWidth < 768) document.getElementById("day-title").scrollIntoView({ behavior: "smooth", block: "start" });
  }));
}

function renderSlots() {
  const title = document.getElementById("day-title");
  const box = document.getElementById("schedule");
  if (!selected) {
    title.textContent = "예약할 수 있는 날이 없어요";
    box.innerHTML = `<div class="card empty">이 달에는 예약할 수 있는 수업이 없어요.<br>다음 달을 확인해 보세요.</div>`;
    return;
  }
  const list = dayInfo(selected).future;
  title.textContent = fmtDay(list[0].starts_at);
  box.innerHTML = `<div class="slot-list">${list.map(slotButton).join("")}</div>`;
  box.querySelectorAll(".slot.free").forEach((el) => {
    el.onclick = () => book(Number(el.dataset.slot), el.dataset.label);
  });
  box.querySelectorAll(".slot.mine").forEach((el) => {
    el.onclick = () => cancel(Number(el.dataset.booking), el.dataset.label, el.dataset.start);
  });
}

function slotButton(s) {
  const label = `${fmtDay(s.starts_at)} ${fmtTime(s.starts_at)}`;
  const time = `${fmtTime(s.starts_at)}~${fmtTime(s.ends_at)}`;
  const note = s.note ? `<div class="s-state">${esc(s.note)}</div>` : "";
  if (s.is_mine) {
    return `<button class="slot mine" data-booking="${s.booking_id}" data-label="${label}" data-start="${s.starts_at}">
      <div class="s-time">${time}</div><div class="s-state">내 예약 · 눌러서 취소</div></button>`;
  }
  if (s.is_booked) {
    return `<button class="slot taken" disabled><div class="s-time">${time}</div><div class="s-state">예약 마감</div></button>`;
  }
  return `<button class="slot free" data-slot="${s.slot_id}" data-label="${label}">
    <div class="s-time">${time}</div><div class="s-state">예약 가능</div>${note}</button>`;
}

async function book(slotId, label) {
  if (remaining <= 0) {
    if (confirm("남은 수업 횟수가 없어요.\n수업권 구매 페이지로 이동할까요?")) location.href = "products.html";
    return;
  }
  if (!confirm(`${label} 수업을 예약할까요?\n예약하면 남은 횟수가 ${remaining}회에서 ${remaining - 1}회로 줄어요.`)) return;
  const { error } = await sb.rpc("book_slot", { p_slot_id: slotId });
  if (error) toast(errMsg(error), "error");
  else toast("예약이 완료되었어요!", "success");
  load();
}

// 예약 취소: 수업 전날까지는 횟수가 돌아오고, 수업 당일(한국 시간 0시부터)에는 1회 차감돼요.
// 차감 여부는 DB 함수(cancel_booking)가 정하고, 화면은 안내 문구만 미리 보여 줘요.
async function cancel(bookingId, label, startIso) {
  if (new Date(startIso) <= new Date()) {
    alert("이미 시작한 수업은 취소할 수 없어요.\n궁금한 점은 스튜디오에 연락해 주세요.");
    return;
  }
  const result = isTodayKst(startIso)
    ? "오늘 수업이라 취소해도 수업 횟수가 돌아오지 않아요. (1회 차감)"
    : "취소하면 수업 횟수 1회가 돌아와요.";
  if (!confirm(`${label} 예약을 취소할까요?\n${result}`)) return;
  const { data, error } = await sb.rpc("cancel_booking", { p_booking_id: bookingId });
  if (error) toast(errMsg(error), "error");
  else toast(data.message, data.deducted ? "info" : "success");
  load();
  updateNoticeCount();
}
