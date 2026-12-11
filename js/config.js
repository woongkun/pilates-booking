// 사이트 설정 값
// 여기 있는 값은 모두 "공개돼도 괜찮은" 값입니다. (비밀 열쇠는 절대 넣지 마세요!)
// DB는 두 개예요. 주소를 보고 자동으로 골라요.
//  - 내 컴퓨터 미리 보기(localhost) → 시험용 DB "pilates-booking-test" (마음껏 시험해도 됨)
//  - 공개 사이트 → 실제 DB "pilates-booking" (진짜 회원·결제)
const DBS = {
  real: {
    SUPABASE_URL: "https://lahetxvdeelhdwpujcws.supabase.co",
    SUPABASE_KEY: "sb_publishable_uJo5C1K0Xz-FRyAA8SP9Mg_18EbNsrS",
    // 푸시 알림 공개 열쇠 (공개돼도 괜찮은 값. 비어 있으면 푸시 켜기 버튼이 안 보여요)
    VAPID_PUBLIC_KEY: "BBlLtLWzOhnbJEgTWQJsPPCjzErEO14Qx5AWrTJFB8QsZPT2IkZrBnZ4dRVJMXDfs25z_DnPdUEALaLh7dvQEK8",
  },
  test: {
    SUPABASE_URL: "https://sekoqyomlopmcxikitan.supabase.co",
    SUPABASE_KEY: "sb_publishable_10HwTOoh2rDetqW3dk-dsQ_O1kJOBSB",
    VAPID_PUBLIC_KEY: "BF3uckNhcgd-iNhbzVfG6H0Wmy7aXLJB2Ye04QIXKzCeUDUsi5qz_E24HFzin79LBihdBNrYvDrXfCFan_IU_pY",
  },
};
const IS_TEST_DB = ["localhost", "127.0.0.1"].includes(location.hostname);

window.APP_CONFIG = {
  ...(IS_TEST_DB ? DBS.test : DBS.real),
  IS_TEST_DB,
  // 수파베이스 공개용 열쇠는 보안 규칙(RLS)이 데이터를 지켜 줍니다
  // 토스페이먼츠 결제위젯 '연습용' 클라이언트 열쇠 (토스 공식 문서 공개 키)
  TOSS_CLIENT_KEY: "test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm",
  STUDIO_NAME: "디바디 필라테스",
  // 스튜디오 정보 (네이버 플레이스 기준, 2026-12-10 확인)
  STUDIO: {
    phone: "0507-1436-3135",
    address: "인천 부평구 부흥로294번길 4 추인타워 4층 401호",
    naverPlace: "https://m.place.naver.com/place/2019806281",
    naverBooking: "https://m.booking.naver.com/booking/13/bizes/1437347",
    instagram: "https://www.instagram.com/debody_pilates",
    talktalk: "http://talk.naver.com/wqfw2rz?frm=mnmb",
  },
};
