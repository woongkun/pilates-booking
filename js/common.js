// 모든 페이지가 같이 쓰는 코드
// - 수파베이스 연결, 로그인 확인, 위쪽 메뉴, 날짜/금액 표시, 알림 메시지

const CFG = window.APP_CONFIG;
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);

// 시험용 DB를 쓰는 중이면(내 컴퓨터 미리 보기) 화면 맨 위에 작게 알려 줘요
if (CFG.IS_TEST_DB) {
  document.addEventListener("DOMContentLoaded", () => {
    const bar = document.createElement("div");
    bar.className = "test-banner";
    bar.textContent = "시험용 DB로 보고 있어요. 실제 회원·결제와는 따로예요.";
    document.body.prepend(bar);
  });
}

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

// 앱(홈 화면 아이콘)으로 열었는지: 앱은 login.html?source=pwa 로 시작해요
if (new URLSearchParams(location.search).get("source") === "pwa") {
  try { sessionStorage.setItem("openedAsApp", "1"); } catch { /* 괜찮아요 */ }
}
function isApp() {
  let flag = null;
  try { flag = sessionStorage.getItem("openedAsApp"); } catch { /* 괜찮아요 */ }
  return flag === "1" || matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

// 로그인/회원가입 뒤 어디로 갈지: 관리자는 관리자 페이지,
// 회원은 수업권 구매 페이지 (앱으로 열었으면 바로 수업 예약)
async function goHomeAfterLogin(userId) {
  const profile = await getProfile(userId);
  if (profile && profile.is_admin) location.replace("admin.html");
  else location.replace(isApp() ? "schedule.html" : "products.html");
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
  else links = [["index.html", "스튜디오 소개"], ["products.html", "수업권 구매"], ["schedule.html", "수업 예약"], ["my-bookings.html", "내 예약"], ["my-payments.html", "내 결제 내역"], ["notices.html", "알림"]];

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
            href === "notices.html" ? ` <span class="badge badge-accent nav-count hidden" id="notice-count"></span>` : ""}</a>`).join("")}
        ${profile
          ? `<span class="nav-user">${esc(profile.name || profile.email)}님</span>
             <button class="btn btn-ghost" id="logout-btn">로그아웃</button>`
          : `<a class="btn nav-cta" href="login.html">로그인 / 회원가입</a>`}
      </nav>
    </div>`;
  const banner = document.querySelector(".test-banner");
  if (banner) banner.after(header); else document.body.prepend(header);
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

// 메뉴의 "알림" 옆에 새 알림 개수 보여 주기 (안 읽은 내 알림 + 새 공지)
async function updateNoticeCount() {
  const el = document.getElementById("notice-count");
  if (!el) return;
  const { data: count } = await sb.rpc("unread_notice_count");
  el.textContent = count ? `새 알림 ${count}` : "";
  el.classList.toggle("hidden", !count);
}

// ---------- 예약 취소 (수업 예약·내 예약 페이지가 같이 씀) ----------
// 수업 전날까지는 횟수가 돌아오고, 수업 당일(한국 시간 0시부터)에는 1회 차감돼요.
// 취소했으면 true 를 돌려줘요.
async function cancelMyBooking(bookingId, label, startIso) {
  if (new Date(startIso) <= new Date()) {
    alert("이미 시작한 수업은 취소할 수 없어요.\n궁금한 점은 스튜디오에 연락해 주세요.");
    return false;
  }
  const result = isTodayKst(startIso)
    ? "오늘 수업이라 취소해도 수업 횟수가 돌아오지 않아요. (1회 차감)"
    : "취소하면 수업 횟수 1회가 돌아와요.";
  if (!confirm(`${label} 예약을 취소할까요?\n${result}`)) return false;
  const { data, error } = await sb.rpc("cancel_booking", { p_booking_id: bookingId });
  if (error) { toast(errMsg(error), "error"); return false; }
  toast(data.message, data.deducted ? "info" : "success");
  updateNoticeCount();
  return true;
}

// ---------- 푸시 알림 ----------
// 상태: "unsupported"(이 브라우저는 안 됨) / "ios-browser"(아이폰은 홈 화면 앱에서만)
//       "denied"(알림을 막아 둠) / "off" / "on"
const isIOSDevice = () => /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

async function pushState() {
  if (!CFG.VAPID_PUBLIC_KEY) return "unsupported";
  if (isIOSDevice() && !isApp()) return "ios-browser";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  return sub ? "on" : "off";
}

function vapidKeyBytes(base64) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// 켜기: 알림 허용 묻기 → 이 기기의 받을 주소 만들기 → DB에 저장
async function enablePush() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    toast("브라우저 설정에서 알림을 허용해 주세요.", "error");
    return false;
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription() ||
    await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidKeyBytes(CFG.VAPID_PUBLIC_KEY) });
  const { endpoint, keys } = sub.toJSON();
  const { error } = await sb.rpc("save_push_subscription", { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth });
  if (error) { toast("푸시 알림을 켜지 못했어요: " + errMsg(error), "error"); return false; }
  toast("푸시 알림을 켰어요.", "success");
  return true;
}

// 끄기: DB에서 지우고 이 기기의 받을 주소도 없애기
async function disablePush() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    await sb.rpc("delete_push_subscription", { p_endpoint: sub.endpoint });
    await sub.unsubscribe();
  }
  toast("푸시 알림을 껐어요.", "success");
  return true;
}

// ---------- 앱(PWA) ----------
// 오프라인 캐시 등록 (https 또는 내 컴퓨터 미리 보기에서만 동작)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

// "홈 화면에 추가" 안내: 휴대폰으로 처음 왔을 때 화면 아래에 살짝 보여 줘요.
// - 이미 앱으로 실행 중이거나, 결제·결제 결과·관리자 페이지에서는 보여 주지 않아요.
// - 안내가 떠 있는 동안 페이지 아래에 그만큼 여백을 둬서, 맨 아래 내용도 올려서 볼 수 있어요.
// - "닫기"를 누르면 30일 동안 다시 보여 주지 않아요.
const INSTALL_HINT_KEY = "installHintClosedAt";
let installPrompt = null;   // 안드로이드 크롬이 주는 "설치" 기회
const INSTALL_MSG = {
  prompt: "홈 화면에 추가하면 바로 열어서 수업을 예약할 수 있어요.",        // 설치 버튼이 있을 때
  ios: "화면 아래 공유 버튼을 누른 뒤 '홈 화면에 추가'를 골라 주세요.",    // 아이폰 사파리
  menu: "브라우저 메뉴에서 '홈 화면에 추가'를 골라 주세요.",              // 삼성 인터넷·카카오톡 등
};

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();       // 크롬 기본 안내 대신 우리 안내를 써요
  installPrompt = e;
  const btn = document.getElementById("install-hint-add");
  if (btn) btn.classList.remove("hidden");
  const msg = document.getElementById("install-hint-msg");
  if (msg) msg.textContent = INSTALL_MSG.prompt;
});
window.addEventListener("appinstalled", () => {
  safeStore(INSTALL_HINT_KEY, String(Date.now() + 10 * 365 * 864e5)); // 설치했으면 다시 안 보여 줌
  closeInstallHint();
});

function safeStore(key, value) {
  try { localStorage.setItem(key, value); } catch { /* 저장 못 해도 괜찮아요 */ }
}
function safeRead(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function setupInstallHint() {
  const standalone = isApp();
  const isPhone = matchMedia("(max-width: 767px)").matches && matchMedia("(pointer: coarse)").matches;
  const page = location.pathname.split("/").pop();
  const skip = /^(products|payment-success|payment-fail|admin|offline)(\.html)?$/.test(page); // 결제·관리 화면은 가리지 않게
  const closedAt = Number(safeRead(INSTALL_HINT_KEY) || 0);
  if (standalone || !isPhone || skip || Date.now() - closedAt < 30 * 864e5) return;

  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const box = document.createElement("div");
  box.className = "install-hint";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "홈 화면에 추가 안내");
  box.innerHTML = `
    <img src="images/icons/icon-192.png" alt="" class="install-hint-icon">
    <div class="install-hint-text">
      <strong>디바디필라테스를 앱처럼 써 보세요</strong>
      <p id="install-hint-msg">${isIOS ? INSTALL_MSG.ios : installPrompt ? INSTALL_MSG.prompt : INSTALL_MSG.menu}</p>
    </div>
    <div class="install-hint-actions">
      ${isIOS ? "" : `<button class="btn ${installPrompt ? "" : "hidden"}" id="install-hint-add">홈 화면에 추가하기</button>`}
      <button class="btn btn-ghost" id="install-hint-close">닫기</button>
    </div>`;
  setTimeout(() => {
    document.body.appendChild(box);
    document.body.style.setProperty("--hint-space", box.offsetHeight + 24 + "px");
    document.body.classList.add("has-install-hint");
    requestAnimationFrame(() => box.classList.add("show"));
    box.querySelector("#install-hint-close").onclick = () => {
      safeStore(INSTALL_HINT_KEY, String(Date.now()));
      closeInstallHint();
    };
    const add = box.querySelector("#install-hint-add");
    if (add) add.onclick = async () => {
      if (!installPrompt) return;
      installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      installPrompt = null;
      if (outcome === "accepted") closeInstallHint();
    };
  }, 2000);
}
function closeInstallHint() {
  const box = document.querySelector(".install-hint");
  if (!box) return;
  box.classList.remove("show");
  document.body.classList.remove("has-install-hint");
  setTimeout(() => box.remove(), 300);
}
document.addEventListener("DOMContentLoaded", setupInstallHint);
