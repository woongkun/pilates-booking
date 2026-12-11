// 수업 예약 페이지: 일주일 단위로 수업 시간을 보여주고 예약/취소해요

let me = null;
let remaining = 0;
let weekStart = startOfWeek(new Date()); // 이번 주 월요일 0시

function startOfWeek(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  const day = (x.getDay() + 6) % 7; // 월요일=0
  x.setDate(x.getDate() - day);
  return x;
}
function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

(async () => {
  me = await requireLogin();
  document.getElementById("prev-week").onclick = () => { weekStart = addDays(weekStart, -7); load(); };
  document.getElementById("next-week").onclick = () => { weekStart = addDays(weekStart, 7); load(); };
  load();
})();

async function loadRemaining() {
  const { data, error } = await sb.rpc("remaining_sessions");
  remaining = error ? 0 : data;
  document.getElementById("remaining").textContent = error ? "-" : remaining;
  document.getElementById("buy-link").className =
    remaining > 0 ? "btn btn-ghost" : "btn"; // 0회면 구매 버튼을 눈에 띄게
}

async function load() {
  const weekEnd = addDays(weekStart, 7);
  document.getElementById("week-range").textContent =
    `${weekStart.getMonth() + 1}/${weekStart.getDate()} ~ ${addDays(weekEnd, -1).getMonth() + 1}/${addDays(weekEnd, -1).getDate()}`;
  // 이번 주보다 앞으로는 못 가게
  document.getElementById("prev-week").disabled = weekStart <= startOfWeek(new Date());

  await loadRemaining();
  const { data, error } = await sb.rpc("get_schedule", {
    p_from: weekStart.toISOString(), p_to: weekEnd.toISOString(),
  });
  const box = document.getElementById("schedule");
  if (error) {
    box.innerHTML = `<p class="muted">일정을 불러오지 못했어요: ${esc(errMsg(error))}</p>`;
    return;
  }

  const now = new Date();
  const slots = data.filter((s) => new Date(s.starts_at) > now || s.is_mine);
  if (!slots.length) {
    box.innerHTML = `<div class="card empty">이 주에는 예약할 수 있는 수업이 없어요.<br>다음 주를 확인해 보세요.</div>`;
    return;
  }

  // 날짜별로 묶기
  const groups = {};
  for (const s of slots) (groups[fmtDay(s.starts_at)] ||= []).push(s);

  box.innerHTML = Object.entries(groups).map(([day, list]) => `
    <div class="day-group">
      <p class="day-title">${day}</p>
      <div class="slot-list">
        ${list.map(slotButton).join("")}
      </div>
    </div>`).join("");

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
