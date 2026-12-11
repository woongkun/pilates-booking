// 관리자 페이지
// 관리자 계정만 들어올 수 있고, 보안 규칙 덕분에 관리자만 모든 기록을 받아올 수 있어요.

let orders = [];
let bookings = [];

(async () => {
  await requireLogin({ admin: true });
  setupTabs();
  setupSlotForm();
  document.getElementById("order-search").oninput = renderOrders;
  document.getElementById("order-status").onchange = renderOrders;
  document.getElementById("booking-filter").onchange = renderBookings;
  document.getElementById("add-product-btn").onclick = addProduct;
  await Promise.all([loadOrders(), loadBookings(), loadMembers(), loadSlots(), loadProducts()]);
})();

function setupTabs() {
  document.querySelectorAll(".admin-tabs .tab").forEach((tab) => {
    tab.onclick = () => {
      document.querySelectorAll(".admin-tabs .tab").forEach((t) => t.classList.toggle("active", t === tab));
      document.querySelectorAll(".panel").forEach((p) =>
        p.classList.toggle("hidden", p.id !== "panel-" + tab.dataset.panel));
    };
  });
}

const who = (p) => p ? `${esc(p.name || "(이름 없음)")}<br><span class="muted" style="font-size:.85rem">${esc(p.email)}</span>` : "-";

// ===================== 결제 내역 =====================
async function loadOrders() {
  const { data, error } = await sb.from("orders")
    .select("*, profiles(name, email, phone)").order("created_at", { ascending: false });
  if (error) return toast("결제 내역을 불러오지 못했어요: " + errMsg(error), "error");
  orders = data;
  const paid = orders.filter((o) => o.status === "paid");
  document.getElementById("st-sales").textContent = won(paid.reduce((n, o) => n + o.amount, 0));
  document.getElementById("st-orders").textContent = paid.length + "건";
  renderOrders();
}

function renderOrders() {
  const q = document.getElementById("order-search").value.trim().toLowerCase();
  const st = document.getElementById("order-status").value;
  const list = orders.filter((o) =>
    (!st || o.status === st) &&
    (!q || `${o.profiles?.name} ${o.profiles?.email}`.toLowerCase().includes(q)));

  document.getElementById("orders-table").innerHTML = list.length ? `
    <table class="list">
      <thead><tr><th>날짜</th><th>회원</th><th>상품</th><th>금액</th><th>결제수단</th><th>상태</th><th>주문번호</th></tr></thead>
      <tbody>${list.map((o) => `
        <tr>
          <td data-label="날짜">${fmtDateTime(o.paid_at || o.created_at)}</td>
          <td data-label="회원">${who(o.profiles)}</td>
          <td data-label="상품">${esc(o.product_name)} (${o.sessions}회)</td>
          <td data-label="금액"><b>${won(o.amount)}</b></td>
          <td data-label="결제수단">${esc(o.method || "-")}</td>
          <td data-label="상태">${orderBadge(o.status)}</td>
          <td data-label="주문번호" class="muted" style="font-size:.8rem">${esc(o.order_id)}</td>
        </tr>`).join("")}
      </tbody>
    </table>` : `<div class="card empty">해당하는 결제 내역이 없어요.</div>`;
}

// ===================== 예약 현황 =====================
async function loadBookings() {
  const { data, error } = await sb.from("bookings")
    .select("id, status, created_at, canceled_at, profiles(name, email, phone), class_slots(starts_at, ends_at)");
  if (error) return toast("예약 현황을 불러오지 못했어요: " + errMsg(error), "error");
  bookings = data.filter((b) => b.class_slots);
  const now = new Date();
  document.getElementById("st-upcoming").textContent =
    bookings.filter((b) => b.status === "booked" && new Date(b.class_slots.starts_at) > now).length + "건";
  renderBookings();
}

function renderBookings() {
  const f = document.getElementById("booking-filter").value;
  const now = new Date();
  let list = bookings.filter((b) => {
    const future = new Date(b.class_slots.starts_at) > now;
    if (f === "canceled") return b.status === "canceled";
    if (b.status !== "booked") return false;
    return f === "upcoming" ? future : !future;
  });
  list.sort((a, b) => new Date(a.class_slots.starts_at) - new Date(b.class_slots.starts_at));
  if (f !== "upcoming") list.reverse();

  document.getElementById("bookings-table").innerHTML = list.length ? `
    <table class="list">
      <thead><tr><th>수업 날짜</th><th>시간</th><th>회원</th><th>전화번호</th><th></th></tr></thead>
      <tbody>${list.map((b) => `
        <tr>
          <td data-label="수업 날짜">${fmtDay(b.class_slots.starts_at)}</td>
          <td data-label="시간">${fmtTime(b.class_slots.starts_at)}~${fmtTime(b.class_slots.ends_at)}</td>
          <td data-label="회원">${who(b.profiles)}</td>
          <td data-label="전화번호">${esc(b.profiles?.phone || "-")}</td>
          <td data-label="">${f === "upcoming"
            ? `<button class="btn btn-ghost btn-sm" onclick="adminCancel(${b.id})">예약 취소</button>` : ""}</td>
        </tr>`).join("")}
      </tbody>
    </table>` : `<div class="card empty">해당하는 예약이 없어요.</div>`;
}

async function adminCancel(id) {
  if (!confirm("이 예약을 취소할까요?\n취소하면 회원에게 수업 횟수 1회가 돌아가요.")) return;
  const { error } = await sb.rpc("cancel_booking", { p_booking_id: id });
  if (error) return toast(errMsg(error), "error");
  toast("예약을 취소했어요.", "success");
  loadBookings(); loadMembers(); loadSlots();
}

// ===================== 회원 목록 =====================
async function loadMembers() {
  const { data, error } = await sb.rpc("admin_member_summary");
  if (error) return toast("회원 목록을 불러오지 못했어요: " + errMsg(error), "error");
  document.getElementById("st-members").textContent = data.length + "명";
  document.getElementById("members-table").innerHTML = data.length ? `
    <table class="list">
      <thead><tr><th>회원</th><th>전화번호</th><th>가입일</th><th>구매</th><th>예약</th><th>남은 횟수</th><th>총 결제</th></tr></thead>
      <tbody>${data.map((m) => `
        <tr>
          <td data-label="회원">${who(m)}</td>
          <td data-label="전화번호">${esc(m.phone || "-")}</td>
          <td data-label="가입일">${fmtDay(m.created_at)}</td>
          <td data-label="구매">${m.paid_sessions}회</td>
          <td data-label="예약">${m.used_sessions}회</td>
          <td data-label="남은 횟수"><b>${m.remaining}회</b></td>
          <td data-label="총 결제">${won(m.total_paid)}</td>
        </tr>`).join("")}
      </tbody>
    </table>` : `<div class="card empty">아직 가입한 회원이 없어요.</div>`;
}

// ===================== 수업 시간 관리 =====================
function setupSlotForm() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  document.getElementById("slot-date").value =
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const hours = [];
  for (let h = 7; h <= 21; h++) hours.push(`${String(h).padStart(2, "0")}:00`);
  document.getElementById("time-checks").innerHTML = hours.map((t) =>
    `<label><input type="checkbox" value="${t}"> ${t}</label>`).join("");
  document.getElementById("add-slots-btn").onclick = addSlots;
}

async function addSlots() {
  const date = document.getElementById("slot-date").value;
  const minutes = Number(document.getElementById("slot-duration").value);
  const note = document.getElementById("slot-note").value.trim() || null;
  const times = [...document.querySelectorAll("#time-checks input:checked")].map((c) => c.value);
  const timeErr = document.getElementById("err-time-checks");
  timeErr.textContent = times.length ? "" : "시작 시간을 하나 이상 골라 주세요.";
  if (!setFieldError("slot-date", date ? "" : "날짜를 골라 주세요.") || !times.length) return;

  const rows = times.map((t) => {
    const start = new Date(`${date}T${t}:00`); // 이 컴퓨터 시간(한국 시간) 기준
    return { starts_at: start.toISOString(), ends_at: new Date(start.getTime() + minutes * 60000).toISOString(), note };
  });
  if (new Date(rows[0].starts_at) < new Date()) return setFieldError("slot-date", "지난 시간은 추가할 수 없어요. 오늘 이후 날짜를 골라 주세요.");

  // 이미 같은 시작 시간이 있으면 빼기
  const { data: exist } = await sb.from("class_slots").select("starts_at")
    .in("starts_at", rows.map((r) => r.starts_at));
  const existSet = new Set((exist || []).map((e) => new Date(e.starts_at).getTime()));
  const newRows = rows.filter((r) => !existSet.has(new Date(r.starts_at).getTime()));
  if (!newRows.length) return toast("선택한 시간은 이미 모두 추가되어 있어요.", "error");

  const { error } = await sb.from("class_slots").insert(newRows);
  if (error) return toast(errMsg(error), "error");
  toast(`${newRows.length}개 수업 시간을 추가했어요.`, "success");
  document.querySelectorAll("#time-checks input").forEach((c) => (c.checked = false));
  document.getElementById("err-time-checks").textContent = "";
  loadSlots();
}

async function loadSlots() {
  const from = new Date();
  const to = new Date(Date.now() + 30 * 24 * 3600 * 1000);
  const { data, error } = await sb.from("class_slots")
    .select("id, starts_at, ends_at, note, bookings(id, status, profiles(name, email))")
    .gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()).order("starts_at");
  if (error) return toast("수업 시간을 불러오지 못했어요: " + errMsg(error), "error");

  document.getElementById("slots-table").innerHTML = data.length ? `
    <table class="list">
      <thead><tr><th>날짜</th><th>시간</th><th>메모</th><th>예약한 회원</th><th></th></tr></thead>
      <tbody>${data.map((s) => {
        const b = (s.bookings || []).find((x) => x.status === "booked");
        return `
        <tr>
          <td data-label="날짜">${fmtDay(s.starts_at)}</td>
          <td data-label="시간">${fmtTime(s.starts_at)}~${fmtTime(s.ends_at)}</td>
          <td data-label="메모">${esc(s.note || "-")}</td>
          <td data-label="예약한 회원">${b ? who(b.profiles) : `<span class="badge badge-gray">비어 있음</span>`}</td>
          <td data-label=""><button class="btn btn-danger btn-sm" onclick="deleteSlot(${s.id}, ${b ? "true" : "false"})">삭제</button></td>
        </tr>`;
      }).join("")}
      </tbody>
    </table>` : `<div class="card empty">앞으로 30일 동안 추가된 수업 시간이 없어요. 위에서 추가해 주세요.</div>`;
}

async function deleteSlot(id, hasBooking) {
  const msg = hasBooking
    ? "이 수업 시간을 삭제할까요?\n예약한 회원이 있어요. 삭제하면 예약도 함께 사라지고, 회원에게 수업 횟수 1회가 돌아가요."
    : "이 수업 시간을 삭제할까요?";
  if (!confirm(msg)) return;
  const { error } = await sb.from("class_slots").delete().eq("id", id);
  if (error) return toast(errMsg(error), "error");
  toast("삭제했어요.", "success");
  loadSlots(); loadBookings(); loadMembers();
}

// ===================== 상품 관리 =====================
async function loadProducts() {
  const { data, error } = await sb.from("products").select("*").order("sort_order").order("id");
  if (error) return toast("상품을 불러오지 못했어요: " + errMsg(error), "error");
  document.getElementById("products-table").innerHTML = `
    <table class="list">
      <thead><tr><th>상품 이름</th><th>수업 횟수</th><th>가격 (원)</th><th>판매중</th><th></th></tr></thead>
      <tbody>${data.map((p) => `
        <tr data-id="${p.id}">
          <td data-label="상품 이름"><input class="p-name" aria-label="상품 이름" value="${esc(p.name)}"></td>
          <td data-label="수업 횟수"><input class="p-sessions" aria-label="수업 횟수" type="number" min="1" value="${p.sessions}"></td>
          <td data-label="가격 (원)"><input class="p-price" aria-label="가격 (원)" type="number" min="100" step="100" value="${p.price}"></td>
          <td data-label="판매중"><input class="p-active" type="checkbox" style="width:auto" ${p.is_active ? "checked" : ""}></td>
          <td data-label=""><button class="btn btn-sm" onclick="saveProduct(${p.id})">저장</button></td>
        </tr>`).join("")}
      </tbody>
    </table>`;
}

async function saveProduct(id) {
  const row = document.querySelector(`#products-table tr[data-id="${id}"]`);
  const upd = {
    name: row.querySelector(".p-name").value.trim(),
    sessions: Number(row.querySelector(".p-sessions").value),
    price: Number(row.querySelector(".p-price").value),
    is_active: row.querySelector(".p-active").checked,
  };
  const bad = { ".p-name": !upd.name, ".p-sessions": upd.sessions < 1, ".p-price": upd.price < 100 };
  for (const [sel, isBad] of Object.entries(bad)) row.querySelector(sel).classList.toggle("invalid", isBad);
  if (Object.values(bad).some(Boolean)) return toast("빨간 칸의 이름, 횟수, 가격을 확인해 주세요.", "error");
  const { error } = await sb.from("products").update(upd).eq("id", id);
  if (error) return toast(errMsg(error), "error");
  toast("상품을 저장했어요.", "success");
}

async function addProduct() {
  const row = {
    name: document.getElementById("np-name").value.trim(),
    sessions: Number(document.getElementById("np-sessions").value),
    price: Number(document.getElementById("np-price").value),
    sort_order: 99,
  };
  const ok = [
    setFieldError("np-name", row.name ? "" : "상품 이름을 입력해 주세요."),
    setFieldError("np-sessions", row.sessions >= 1 ? "" : "수업 횟수를 1 이상으로 입력해 주세요."),
    setFieldError("np-price", row.price >= 100 ? "" : "가격을 100원 이상으로 입력해 주세요."),
  ];
  if (ok.includes(false)) return document.getElementById(["np-name", "np-sessions", "np-price"][ok.indexOf(false)]).focus();
  const { error } = await sb.from("products").insert(row);
  if (error) return toast(errMsg(error), "error");
  toast("상품을 추가했어요.", "success");
  ["np-name", "np-sessions", "np-price"].forEach((id) => (document.getElementById(id).value = ""));
  loadProducts();
}
