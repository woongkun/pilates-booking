// 디바디필라테스 앱(PWA) 오프라인 캐시 + 푸시 알림 받기
// - 한 번 열어 본 페이지는 인터넷이 끊겨도 다시 열 수 있게 저장해 둬요.
// - 로그인·예약·결제(Supabase, 토스)는 절대 저장하지 않아요. 항상 최신 값만 써요.
// 이 파일을 고치면 아래 CACHE 숫자를 꼭 1 올려 주세요. (예전 저장본이 자동으로 지워져요)

const CACHE = "debody-v6";
const PRECACHE = [
  "offline.html",
  "css/style.css?v=17",
  "js/config.js?v=17",
  "js/common.js?v=17",
  "images/logo.png",
  "images/logo-mark.png",
  "images/logo-text.png",
  "images/favicon.png",
  "images/icons/icon-192.png",
];

// 저장하지 않고 항상 인터넷으로만 보내는 곳
const NEVER_CACHE = [/\.supabase\.co$/, /tosspayments\.com$/];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (!url.protocol.startsWith("http")) return;
  if (NEVER_CACHE.some((re) => re.test(url.hostname))) return;
  if (url.pathname.endsWith(".webmanifest")) return;   // 앱 정보는 늘 최신으로 (저장 안 함)

  // 페이지(HTML): 인터넷 먼저 → 안 되면 저장본 → 그것도 없으면 오프라인 안내
  if (req.mode === "navigate") {
    e.respondWith(pageFirstNetwork(req, url));
    return;
  }
  // 그 밖의 파일(CSS·JS·사진·글꼴): 저장본을 먼저 보여 주고 뒤에서 새로 받아 둠
  e.respondWith(staleWhileRevalidate(req));
});

async function pageFirstNetwork(req, url) {
  const cache = await caches.open(CACHE);
  const key = url.origin + url.pathname;   // 주소 뒤 ?… (결제 번호 등)는 빼고 저장
  try {
    const res = await fetch(req);
    if (res.ok && url.origin === self.location.origin) cache.put(key, res.clone());
    return res;
  } catch {
    return (await cache.match(key)) ||
      (await cache.match(url.origin + url.pathname + ".html")) ||
      (await cache.match("offline.html"));
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  const network = fetch(req)
    .then((res) => {
      if (res.ok || res.type === "opaque") cache.put(req, res.clone());
      return res;
    })
    .catch(() => cached);
  return cached || network;
}

// ---------- 푸시 알림 ----------
// send-push 서버가 보낸 내용 { title, body, url, tag } 을 휴대폰·컴퓨터 알림으로 보여 줘요.
self.addEventListener("push", (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { data = { body: e.data && e.data.text() }; }
  const title = data.title || "디바디필라테스";
  e.waitUntil(self.registration.showNotification(title, {
    body: data.body || "",
    icon: "images/icons/icon-192.png",
    badge: "images/icons/favicon-32.png",
    tag: data.tag,
    data: { url: data.url || "notices.html" },
  }));
});

// 알림을 누르면: 열려 있는 앱 창이 있으면 그 창에서, 없으면 새로 열기
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "notices.html", self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const win = wins.find((w) => w.url.startsWith(self.registration.scope));
    if (win) { await win.focus(); return win.navigate(url); }
    return self.clients.openWindow(url);
  })());
});
