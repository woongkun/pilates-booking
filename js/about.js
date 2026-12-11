// 스튜디오 소개 페이지 (로그인 없이 누구나 볼 수 있어요)

(async () => {
  const S = CFG.STUDIO;

  // 스튜디오 정보 채우기 (정보는 js/config.js 한 곳에서만 고치면 돼요)
  document.getElementById("addr").textContent = S.address;
  const telHref = "tel:" + S.phone.replace(/-/g, "");
  const telLink = document.getElementById("tel-link");
  telLink.textContent = S.phone;
  telLink.href = telHref;
  for (const id of ["hero-tel", "bottom-tel"]) document.getElementById(id).href = telHref;
  document.getElementById("insta-link").href = S.instagram;
  document.getElementById("naver-link").href = S.naverPlace;
  document.getElementById("footer-info").innerHTML =
    `${esc(CFG.STUDIO_NAME)}<br>${esc(S.address)}<br>상담 전화 ${esc(S.phone)}`;

  // 로그인 상태에 따라 메뉴와 버튼 바꾸기
  const { data: { session } } = await sb.auth.getSession();
  let profile = null;
  if (session) {
    profile = (await getProfile(session.user.id)) ||
      { id: session.user.id, email: session.user.email, name: "", is_admin: false };
  }
  renderHeader(profile);

  if (profile) {
    const [href, label] = profile.is_admin
      ? ["admin.html", "관리자 페이지로 가기"]
      : ["products.html", "수업권 구매하기"];
    for (const id of ["hero-cta", "bottom-cta", "news-cta"]) {
      const a = document.getElementById(id);
      a.href = href;
      a.textContent = id === "news-cta" && !profile.is_admin ? "체험레슨 구매하기" : label;
    }
  }
})();
