// 모든 페이지가 같이 쓰는 코드
// - 수파베이스 연결, 로그인 확인, 위쪽 메뉴, 날짜/금액 표시, 알림 메시지

const CFG = window.APP_CONFIG;
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);

// ---------- 표시 도우미 ----------
const won = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";

function fmtDateTime(iso) {
  return new Date(iso).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
}
function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString("ko-KR", {
    timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false,
  });
}
function fmtDay(iso) {
  return new Date(iso).toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short",
  });
}

// 한국 날짜("2026-12-15")로 바꾸기 → 같은 날인지 비교할 때 사용
function kstDate(iso) {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" });
}
// 오늘(한국 시간) 수업인가? (당일 취소 안내 문구용. 실제 차감 판단은 DB 함수 cancel_booking 이 해요)
function isTodayKst(iso) {
  return kstDate(iso) === kstDate(new Date());
}

// 예약 상태 표시
const BOOKING_STATUS = {
  booked: ["예약됨", "green"],
  canceled: ["취소됨 · 횟수 돌려줌", "gray"],
  late_canceled: ["당일 취소 · 1회 차감", "red"],
};
function bookingBadge(status) {
  const [label, color] = BOOKING_STATUS[status] || [status, "gray"];
  return `<span class="badge badge-${color}">${label}</span>`;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
  ));
}

const ORDER_STATUS = {
  pending: ["결제 대기", "gray"], paid: ["결제 완료", "green"],
  failed: ["결제 실패", "red"], canceled: ["결제 취소", "gray"],
};
function orderBadge(status) {
  const [label, color] = ORDER_STATUS[status] || [status, "gray"];
  return `<span class="badge badge-${color}">${label}</span>`;
}

// 오류 메시지를 이해하기 쉬운 한국어로
function errMsg(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e);
  const map = [
    ["Invalid login credentials", "이메일 또는 비밀번호가 맞지 않아요."],
    ["User already registered", "이미 가입된 이메일이에요. 로그인해 주세요."],
    ["Password should be at least", "비밀번호는 6글자 이상이어야 해요."],
    ["Unable to validate email address", "이메일 형식이 올바르지 않아요."],
    ["rate limit", "요청이 너무 많아요. 잠시 후 다시 시도해 주세요."],
    ["Failed to fetch", "인터넷 연결을 확인해 주세요."],
  ];
  for (const [k, v] of map) if (m.includes(k)) return v;
  return m;
}

// 입력칸 오류 표시: 칸을 빨갛게 하고 바로 아래에 안내 문구를 보여 줘요.
// msg 가 빈 문자열이면 원래대로 돌려요. 오류 문구 칸이 없으면 자동으로 만들어요.
// 고치기 시작하면(글자를 입력하면) 빨간색이 자동으로 없어져요.
function setFieldError(inputId, msg) {
  const input = document.getElementById(inputId);
  if (!input) return;
  let box = document.getElementById("err-" + inputId);
  if (!box) {
    box = document.createElement("p");
    box.className = "field-error";
    box.id = "err-" + inputId;
    // 안내 문구(.field-hint)가 바로 뒤에 있으면 그 뒤에 넣어요
    const after = input.nextElementSibling?.classList.contains("field-hint") ? input.nextElementSibling : input;
    after.insertAdjacentElement("afterend", box);
  }
  box.textContent = msg;
  input.classList.toggle("invalid", !!msg);
  input.setAttribute("aria-invalid", msg ? "true" : "false");
  if (msg) input.setAttribute("aria-describedby", box.id);
  if (!input.dataset.errWatch) {
    input.dataset.errWatch = "1";
    const clear = () => { if (input.classList.contains("invalid") && !input.dataset.liveCheck) setFieldError(inputId, ""); };
    input.addEventListener("input", clear);
    input.addEventListener("change", clear);
  }
  return !msg;
}

// 화면 아래쪽에 잠깐 뜨는 알림
function toast(msg, type = "info") {
  let box = document.getElementById("toast-box");
  if (!box) {
    box = document.createElement("div");
    box.id = "toast-box";
    document.body.appendChild(box);
  }
  const t = document.createElement("div");
  t.className = `toast toast-${type}`;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.classList.add("hide"), 3000);
  setTimeout(() => t.remove(), 3500);
}

// ---------- 로그인 확인 ----------
async function getProfile(userId) {
  const { data } = await sb.from("profiles").select("*").eq("id", userId).single();
  return data;
}

// 로그인이 필요한 페이지 맨 처음에 부릅니다.
// opts.admin = true 이면 관리자만 들어올 수 있어요.
async function requireLogin(opts = {}) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    location.replace("login.html");
    return new Promise(() => {}); // 이동하는 동안 아래 코드 멈춤
  }
  const profile = (await getProfile(session.user.id)) ||
    { id: session.user.id, email: session.user.email, name: "", is_admin: false };
  if (opts.admin && !profile.is_admin) {
    alert("관리자만 들어올 수 있는 페이지예요.");
    location.replace("products.html");
    return new Promise(() => {});
  }
  renderHeader(profile);
  showSavedToast();
  return { user: session.user, profile };
}

// 로그인/회원가입 뒤 어디로 갈지: 관리자는 관리자 페이지, 회원은 수업권 구매 페이지
async function goHomeAfterLogin(userId) {
  const profile = await getProfile(userId);
  location.replace(profile && profile.is_admin ? "admin.html" : "products.html");
}

// 다음 페이지에서 보여 줄 알림 (페이지를 옮기면 알림이 사라지니까 잠깐 저장해 둬요)
function toastNextPage(msg, type = "success") {
  sessionStorage.setItem("nextToast", JSON.stringify({ msg, type }));
}
function showSavedToast() {
  const saved = sessionStorage.getItem("nextToast");
  if (!saved) return;
  sessionStorage.removeItem("nextToast");
  const { msg, type } = JSON.parse(saved);
  toast(msg, type);
}

async function logout() {
  await sb.auth.signOut();
  location.replace("login.html");
}

// ---------- 위쪽 메뉴 ----------
// profile 이 없으면(로그인 전) 소개 페이지용 메뉴를 그려요.
function renderHeader(profile) {
  const page = (p) => (p.split("/").pop() || "index.html").replace(/\.html$/, "") || "index";
  const here = page(location.pathname);
  let links;
  if (!profile) links = [["index.html", "스튜디오 소개"], ["index.html#program", "프로그램"], ["index.html#location", "오시는 길"]];
  else if (profile.is_admin) links = [["admin.html", "관리자"], ["schedule.html", "수업 일정"], ["index.html", "스튜디오 소개"]];
  else links = [["index.html", "스튜디오 소개"], ["products.html", "수업권 구매"], ["schedule.html", "수업 예약"], ["my-payments.html", "내 결제 내역"], ["my-payments.html#notices", "알림"]];

  const header = document.createElement("header");
  header.className = "site-header";
  header.innerHTML = `
    <div class="header-inner">
      <a class="logo" href="index.html" aria-label="${esc(CFG.STUDIO_NAME)} 처음 화면">
        <img src="images/logo-mark.png" alt="" class="logo-mark">
        <span class="logo-name">
          <strong>${esc(CFG.STUDIO_NAME)}</strong>
          <img src="images/logo-text.png" alt="DE:BODY PILATES" class="logo-text">
        </span>
      </a>
      <button class="btn btn-ghost menu-btn" aria-expanded="false">메뉴</button>
      <nav class="nav">
        ${links.map(([href, label]) =>
          `<a href="${href}" class="${!href.includes("#") && page(href) === here ? "active" : ""}">${label}${
            href.endsWith("#notices") ? ` <span class="badge badge-accent nav-count hidden" id="notice-count"></span>` : ""}</a>`).join("")}
        ${profile
          ? `<span class="nav-user">${esc(profile.name || profile.email)}님</span>
             <button class="btn btn-ghost" id="logout-btn">로그아웃</button>`
          : `<a class="btn nav-cta" href="login.html">로그인 / 회원가입</a>`}
      </nav>
    </div>`;
  document.body.prepend(header);
  const menuBtn = header.querySelector(".menu-btn");
  menuBtn.onclick = () => {
    const open = header.classList.toggle("open");
    menuBtn.textContent = open ? "닫기" : "메뉴";
    menuBtn.setAttribute("aria-expanded", open);
  };
  header.querySelectorAll(".nav a").forEach((a) => (a.onclick = () => {
    header.classList.remove("open");
    menuBtn.textContent = "메뉴";
    menuBtn.setAttribute("aria-expanded", "false");
  }));
  const lo = header.querySelector("#logout-btn");
  if (lo) lo.onclick = logout;
  if (profile && !profile.is_admin) updateNoticeCount();
}

// 메뉴의 "알림" 옆에 안 읽은 알림 개수 보여 주기
async function updateNoticeCount() {
  const el = document.getElementById("notice-count");
  if (!el) return;
  const { count } = await sb.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  el.textContent = count ? `새 알림 ${count}` : "";
  el.classList.toggle("hidden", !count);
}
