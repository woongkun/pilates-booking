// 로그인 페이지 (회원가입은 signup.html)

// 예전 주소(login.html?tab=signup)로 들어오면 회원가입 페이지로
if (new URLSearchParams(location.search).get("tab") === "signup") location.replace("signup.html");

// 이미 로그인되어 있으면 바로 이동
sb.auth.getSession().then(({ data: { session } }) => {
  if (session) goHomeAfterLogin(session.user.id);
});

document.getElementById("login-form").onsubmit = async (e) => {
  e.preventDefault();
  const msg = document.getElementById("login-msg");
  const btn = e.target.querySelector("button");
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-pw").value;
  msg.textContent = "";

  // 빈칸·형식 검사: 틀린 칸을 빨간색으로
  const okEmail = setFieldError("login-email",
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? "" : "이메일을 확인해 주세요. 예: example@email.com");
  const okPw = setFieldError("login-pw", password ? "" : "비밀번호를 입력해 주세요.");
  if (!okEmail) return document.getElementById("login-email").focus();
  if (!okPw) return document.getElementById("login-pw").focus();

  btn.disabled = true;
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) {
    const text = errMsg(error);
    if (text.includes("이메일 또는 비밀번호")) {
      setFieldError("login-email", " ");          // 두 칸 모두 빨간색 (문구는 비밀번호 칸 아래에만)
      setFieldError("login-pw", text + " 다시 입력해 주세요.");
      document.getElementById("login-pw").select();
    } else {
      msg.textContent = text;
    }
    btn.disabled = false;
    return;
  }
  goHomeAfterLogin(data.user.id);
};
