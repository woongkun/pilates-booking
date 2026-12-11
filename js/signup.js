// 회원가입 페이지 (이메일 인증 없이 가입하면 바로 로그인돼요)

// 이미 로그인되어 있으면 바로 이동
sb.auth.getSession().then(({ data: { session } }) => {
  if (session) goHomeAfterLogin(session.user.id);
});

const $ = (id) => document.getElementById(id);

// 전화번호: 숫자만 입력해도 010-1234-5678 모양으로
$("su-phone").addEventListener("input", (e) => {
  const d = e.target.value.replace(/\D/g, "").slice(0, 11);
  e.target.value =
    d.length < 4 ? d :
    d.length < 8 ? `${d.slice(0, 3)}-${d.slice(3)}` :
    d.length < 11 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` :
    `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
});

// 비밀번호 보기
$("show-pw").onchange = (e) => {
  const type = e.target.checked ? "text" : "password";
  $("su-pw").type = type;
  $("su-pw2").type = type;
};

// 입력칸 검사 규칙: 문제가 있으면 오류 문구, 없으면 빈 문자열
// (순서 = 화면 순서. 여러 칸이 틀리면 맨 위의 틀린 칸으로 커서가 가요)
const rules = {
  email: () => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test($("su-email").value.trim()) ? "" : "이메일 형식을 확인해 주세요. 예: example@email.com"),
  name: () => ($("su-name").value.trim().length >= 2 ? "" : "이름을 2글자 이상 입력해 주세요."),
  phone: () => (/^01[016789]-\d{3,4}-\d{4}$/.test($("su-phone").value) ? "" : "휴대폰 번호를 확인해 주세요. 예: 010-1234-5678"),
  pw: () => ($("su-pw").value.length >= 6 ? "" : "비밀번호는 6글자 이상이어야 해요."),
  pw2: () => ($("su-pw2").value && $("su-pw2").value === $("su-pw").value ? "" : "비밀번호가 서로 달라요. 다시 입력해 주세요."),
  agree: () => ($("agree").checked ? "" : "개인정보 수집·이용에 동의해 주세요."),
};
const fieldOf = { name: "su-name", phone: "su-phone", email: "su-email", pw: "su-pw", pw2: "su-pw2", agree: "agree" };

// 공통 함수 setFieldError(js/common.js)로 빨간색 + 안내 문구 표시
const showError = (key) => setFieldError(fieldOf[key], rules[key]());

// 입력칸에서 나갈 때 바로 검사 (한 번 틀린 칸은 고치는 동안에도 다시 검사)
for (const key of Object.keys(rules)) {
  const el = $(fieldOf[key]);
  el.dataset.liveCheck = "1"; // 이 페이지는 직접 다시 검사하므로 자동으로 지우지 않음
  el.addEventListener(key === "agree" ? "change" : "blur", () => showError(key));
  el.addEventListener("input", () => { if (el.classList.contains("invalid")) showError(key); });
}

$("signup-form").onsubmit = async (e) => {
  e.preventDefault();
  const msg = $("signup-msg");
  msg.textContent = "";

  const results = Object.keys(rules).map(showError);
  if (results.includes(false)) {
    const firstBad = Object.keys(rules)[results.indexOf(false)];
    $(fieldOf[firstBad]).focus();
    return;
  }

  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true;
  btn.textContent = "가입하는 중...";

  const { data, error } = await sb.auth.signUp({
    email: $("su-email").value.trim(),
    password: $("su-pw").value,
    options: { data: { name: $("su-name").value.trim(), phone: $("su-phone").value } },
  });

  if (error || !data.session) {
    // 이미 가입된 이메일이면 수파베이스가 세션 없이 응답해요
    msg.textContent = error ? errMsg(error) : "이미 가입된 이메일이에요. 로그인해 주세요.";
    btn.disabled = false;
    btn.textContent = "회원가입하기";
    return;
  }
  toastNextPage(`회원가입이 완료되었어요! ${$("su-name").value.trim()}님 환영해요.`);
  goHomeAfterLogin(data.user.id);
};
