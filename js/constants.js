// 교수님머리뽑기 핵심 게임 데이터 & 밸런스 상수

export const GAME_DURATION = 75.0;        // 1초 = 강의 1분 (09:00 -> 10:15)
export const SPURT_TIME = 55.0;           // 09:55 스퍼트 시작
export const OVERTIME_TRIGGER_TIME = 62.0; // 연장 수업 이벤트 판정 시각
export const OVERTIME_BONUS = 10.0;       // +10초 연장 (총 85초 = 10:25)
export const OVERTIME_CHANCE = 0.35;      // 연장 수업 발동 확률
export const TARGET_STRANDS = 50;         // 총 50가닥 (무적발 완주 시 대학원 납치)
export const EARLY_NEGO_MIN = 10;         // 조기 협상 최소 가닥
export const TUITION_GOAL = 500000;       // 에타 벼락부자 휴학 목표 금액
export const WIG_QTE_LIMIT = 1.0;        // 가발 다시 씌우기 제한 시간 (1.0초)

// v4 손맛: 끝까지 당긴 채 '버텨야' 뽑힘 (초). 놓으면 처음부터 + 교수님이 움찔(의심↑)
export const PULL_HOLD = { normal: 0.26, gray: 0.42, gold: 0.95, pin: 0.5 };

// v4 의심도: 교수님 머리 위 '?' → '??' → '?!' 로 보임. 얼굴 들이대기는 의심이 쌓였을 때만
export const SUSPICION = {
  pluck: { normal: 9, gray: 11, gold: 45, pin: 0 },
  comboExtra: 4,          // 1초 안에 연달아 뽑으면 한 가닥마다 추가
  snapBase: 4,            // 덜 뽑고 놓으면 (고무줄 튕김)
  snapByProgress: 16,
  hesitatePerSec: 26,     // 어정쩡하게 잡고만 있으면
  decayWriting: 11,       // 판서 중 손 뗀 상태
  decayPulling: 3,
  decayWatch: 30,         // 돌아봤는데 아무것도 없음
  tier: [30, 55, 80],     // ? / ?? / ?!
  lungeAt: 80,            // 돌아볼 때 이 이상이면 얼굴 들이대기
  burstAt: 96,            // 거의 꽉 차면 바로 돌아봄 (최대 100, 매 프레임 조금씩 식으므로 100 비교는 안 걸림)
  lungeCooldown: 12,
};

export const HAIR_GRADES = {
  normal: {
    id: "normal",
    label: "일반 검은 가닥",
    shortLabel: "일반(N)",
    rank: "N",
    value: 1,
    basePrice: 15000,
    color: 0x22242c,
    emissive: 0x000000,
  },
  gray: {
    id: "gray",
    label: "새치",
    shortLabel: "새치(R)",
    rank: "R",
    value: 1,
    basePrice: 36000,
    color: 0xdbe3ee,
    emissive: 0x1e293b,
  },
  gold: {
    id: "gold",
    label: "황금 정수리 가닥",
    shortLabel: "황금(SSR)",
    rank: "SSR",
    value: 10,
    basePrice: 125000,
    color: 0xf7c948,
    emissive: 0x8a5b00,
  },
  pin: {
    id: "pin",
    label: "가발 고정핀",
    shortLabel: "고정핀(함정)",
    rank: "TRAP",
    value: 0,
    basePrice: 0,
    color: 0x9aa4b2,
    emissive: 0x000000,
  },
};

export const PROFESSORS = {
  hothead: {
    id: "hothead",
    name: "다혈질 교수님",
    badge: "🔥 다혈질 · 고정가 1.35배",
    hint: "성질이 급하고 시세가 가장 비쌉니다",
    chalkLine: "전부 시험범위!! 질문 금지",
    chalkSub: "E = F?   평균 18점 예상",
    difficulty: "상",
    jacketColor: 0x6b2626,
    tieColor: 0xd93838,
    hairTint: 0x262224,
    writeSpeed: 1.55,
    turnInterval: [2.1, 4.1],
    warnFront: 0.46,
    warnFrontSpurt: 0.36,
    watchDur: [1.15, 1.75],
    fakeChance: 0.1,
    feintChance: 0.28,
    priceMult: 1.35,
    grayCount: 4,
    goldCount: 2,
    pinCount: 0,
    caughtEnding: "window_throw",
  },
  crybaby: {
    id: "crybaby",
    name: "소심·울보 교수님",
    badge: "😢 소심·울보 · 새치 많음",
    hint: "경고 여유가 길고 새치가 많아 효자 루트 유리",
    chalkLine: "다들 시험공부 힘내요 ㅠ.ㅠ",
    chalkSub: "서술형 3문제만 (아마도)",
    difficulty: "하",
    jacketColor: 0x3b4d63,
    tieColor: 0x6ca6d9,
    hairTint: 0x2d323b,
    writeSpeed: 0.85,
    turnInterval: [3.2, 5.6],
    warnFront: 0.62,
    warnFrontSpurt: 0.48,
    watchDur: [1.1, 1.55],
    fakeChance: 0.05,
    feintChance: 0.15,
    priceMult: 1.0,
    grayCount: 14,
    goldCount: 2,
    pinCount: 0,
    caughtEnding: "cry_cancel",
  },
  wig: {
    id: "wig",
    name: "의심병·가발 교수님",
    badge: "🕶️ 의심병·가발 · 훼이크 주의",
    hint: "뒤돌아보는 척 훼이크와 정수리 가발 고정핀 주의!",
    chalkLine: "※ 가발 절대 아님 ※",
    chalkSub: "앞자리도 다 보인다… 아마도",
    difficulty: "중",
    jacketColor: 0x2d323e,
    tieColor: 0x7b52ab,
    hairTint: 0x1a1a22,
    writeSpeed: 1.15,
    turnInterval: [2.5, 4.6],
    warnFront: 0.52,
    warnFrontSpurt: 0.40,
    watchDur: [1.25, 1.85],
    fakeChance: 0.34,
    feintChance: 0.22,
    priceMult: 1.15,
    grayCount: 6,
    goldCount: 2,
    pinCount: 3,
    caughtEnding: "wig_suspend",
  },
};

export const PROF_LINES = {
  common: {
    pluck: ["…어? 모기 물렸나?", "뒤통수가 왜 싸하지…"],
    gold: ["앗!! 정수리가 왜 시려?!", "으악!! 내 마지막 황금 모근이!!"],
    alert: ["거기 앞자리, 뭐 하는 거야?", "방금 누가 만진 것 같은데…", "…수상한데?"],
    watch: ["이거 시험에 나온다! 다 보고 있어!", "필기들 잘 하고 계시죠…?", "앞자리 자네… 손 왜 들고 있나?"],
    lunge: ["너 지금 내 머리 만졌지?!!", "방금… 분명 뜯기는 느낌 났는데…", "자네… 내 정수리에 손댔지?!"],
    fake: ["…흠. 기분 탓인가.", "잠깐 분필 좀 고르고…"],
    feint: ["음… 어디까지 했더라", "(분필 뚝)", "에취!"],
    clutch: ["…방금 뭔가 지나간 것 같은데?"],
    survive: ["…착각이었나. 계속 적게.", "열심히 필기하는구먼."],
    question: ["오, 좋은 질문일세! 칠판에 적어 주지!"],
    spurt: ["자, 시간이 얼마 안 남았다!!"],
  },
  hothead: {
    pluck: ["어이! 뒤통수가 따갑네?", "모기가 벌써 나왔나?!"],
  },
  crybaby: {
    pluck: ["흐흑… 스트레스성 탈모인가 ㅠ", "왜 자꾸 정수리가 허전하지…"],
  },
  wig: {
    pluck: ["가발… 아니 머리가 움직였나?!", "어? 바람이 세게 부나…?"],
  },
};

export const SHOP_ITEMS = [
  {
    id: "scapegoat",
    name: "앞자리 친구 희생양",
    icon: "🫵",
    price: 60000,
    desc: "들키면 1번, 옆자리에 뒤집어씌우기",
  },
  {
    id: "question",
    name: "질문 찬스",
    icon: "🙋",
    price: 45000,
    desc: "3.5초 동안 절대 안 뒤돌아봄",
  },
  {
    id: "tweezers",
    name: "고급 핀셋",
    icon: "🥢",
    price: 70000,
    desc: "가발핀 빨간 경고 · 황금/새치 정밀 조준",
  },
];

export const ENDINGS = {
  aplus_nego: {
    id: "aplus_nego",
    title: "A+ 수석 협상",
    grade: "A+",
    stampColor: "#16a34a",
    quote: "\"48가닥 이상이라니… 자네가 교수 하게.\"",
    sub: "풍성한(?) 협상 카드로 전설의 A+를 따냈습니다.",
    hint: "48~50가닥을 모은 뒤 성적 협상에 성공",
    good: true,
  },
  compromise: {
    id: "compromise",
    title: "현실 타협 학점",
    grade: "B+",
    stampColor: "#2563eb",
    quote: "\"35가닥 돌려드릴 테니 이 학점만 주세요…!\"",
    sub: "적당한 가닥 수로 현실적인 학점을 지켜냈습니다.",
    hint: "10~47가닥 사이로 종소리·조기 협상 진행",
    good: true,
  },
  window_throw: {
    id: "window_throw",
    title: "창문 밖 퇴장 (F)",
    grade: "F",
    stampColor: "#dc2626",
    quote: "\"자네, 재수강일세! 창문으로 나가게! 슝— ✨\"",
    sub: "다혈질 교수님에게 딱 걸려 301호 창밖 하늘로 날아갔습니다.",
    hint: "다혈질 교수님 수업에서 뽑다가 적발",
    good: false,
  },
  cry_cancel: {
    id: "cry_cancel",
    title: "양심의 가책 (D0·휴강)",
    grade: "D0",
    stampColor: "#ea580c",
    quote: "\"흑흑… 왜 내 머리를… 오늘은 휴강입니다…\"",
    sub: "소심한 교수님이 눈물을 흘리며 뛰쳐나가 강제 D0 처리되었습니다.",
    hint: "소심·울보 교수님 수업에서 뽑다가 적발",
    good: false,
  },
  wig_suspend: {
    id: "wig_suspend",
    title: "무기정학 (가발의 비밀)",
    grade: "정학",
    stampColor: "#9333ea",
    quote: "\"자네… 보았군. 교무처에서 보세.\"",
    sub: "가발 고정핀을 건드려 정수리 비밀이 만천하에 드러났습니다.",
    hint: "가발 고정핀을 건드린 뒤 1초 안에 못 덮음",
    good: false,
  },
  grad_kidnap: {
    id: "grad_kidnap",
    title: "대학원 납치",
    grade: "석사",
    stampColor: "#0f766e",
    quote: "\"손재주가 정교하구먼… 내 연구실로 오게.\"",
    sub: "종이 치기도 전에 50가닥을 완벽히 뽑아 연구실 스카우트 당했습니다.",
    hint: "75초 종 치기 전 누적 50가닥 무적발 완주",
    good: true,
  },
  filial_aplus: {
    id: "filial_aplus",
    title: "효자 엔딩 (A+)",
    grade: "A+",
    stampColor: "#0284c7",
    quote: "\"검은 머리는 안 뽑고 내 새치만 골라 뽑아 준 건가… 감동일세!\"",
    sub: "교수님의 흰머리만 정성스레 정리해 드려 만장일치 A+를 받았습니다.",
    hint: "검은/황금 가닥 없이 새치(R)만 3가닥 이상 뽑고 협상",
    good: true,
  },
  eta_rich: {
    id: "eta_rich",
    title: "에타 벼락부자 (휴학)",
    grade: "휴학",
    stampColor: "#d97706",
    quote: "\"등록금 50만 원 벌었다! 이번 학기 탈주합니다!\"",
    sub: "성적 협상 대신 에타 암시장에서 한몫 단단히 챙기고 휴학계를 냈습니다.",
    hint: "누적 통장 ₩500,000 이상 달성 후 휴학계 제출",
    good: true,
  },
};

export const ENDING_ORDER = [
  "aplus_nego",
  "compromise",
  "window_throw",
  "cry_cancel",
  "wig_suspend",
  "grad_kidnap",
  "filial_aplus",
  "eta_rich",
];

export const INITIAL_ETA_POSTS = [
  {
    author: "익명1",
    time: "방금",
    title: "301호 교수님 오늘 따라 뒤통수가 휑한데 기분 탓임?",
    body: "나만 그렇게 보이나 정수리 쪽이 빛나는 것 같음",
    hot: true,
  },
  {
    author: "익명2",
    time: "1분 전",
    title: "[급구] 새치 1가닥 3만 원 넘으면 바로 삽니다",
    body: "내일 재수강 컷이라 성적표 부적이 필요함 ㅠㅠ",
    hot: false,
  },
  {
    author: "익명3",
    time: "3분 전",
    title: "앞자리 앉은 애 계속 손 위로 올렸다 내렸다 뭐 하냐ㅋㅋ",
    body: "필기하는 척하면서 팔 움직임 개 수상함",
    hot: false,
  },
];
