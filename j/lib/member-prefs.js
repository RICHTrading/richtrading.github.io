// 회원별 매매 설정(대표 결정 2026-12-01 — 동업자가 컨트롤러 #ctl에서 범위 회원마다 정함, 회원 앱은 바꾸지 않음). 허브·실행기·앱이 같이 쓰는 한 곳.
// - 배율(lev): auto(기본 — 지금 그대로: 일반 회원 follow-rules autoRun.levByWeather, 프로 pro-rules lev, 투빗 50) · low(follow-rules autoRun.levPresets.low —
//   맑음 40·흐림 35·폭풍 30 — 2026-12-16 동업자 요청) · altlow·altlow2(알트만 저레버 1·2 — 비트는 날씨 따라 1이 50·45·40, 2가 40·35·30, 알트는 둘 다 30·25·20. 대표 결정 2026-12-11) · high(levPresets.high — 50·50·40) · manual(동업자가 넣은 정수 하나 PREF_LEV_MANUAL_MIN~MAX — 실행기 배율 천장을 넘지 않게 실행기가 자름).
//   다음 새 AI 신호 1차부터(장부 lev 고정 — 열린 매매는 연 그때 배율). 프로 회원도 auto가 아니면 이 값(동업자가 고른 것). 투빗 회원도 auto가 아니면 이 값(exec/lib/pro.js
//   PREF_LEV_EXCHANGES — 대표 결정 2026-12-11), auto면 50.
// - 방향(dir): auto(기본) · long · short = '고른 쪽만 진입' — long이면 새 숏 AI 신호 1차를 받지 않고(그 신호는 pass처럼 기다림만 지움), short면 반대.
//   rand(동전던지기 — 동업자 요청 2026-12-22)면 AI 방향과 상관없이 새 AI 신호 1차마다 롱·숏 반반: 허브가 (종목, 5분 칸, 회원)마다 정함(hub/lib/relay-split.js coinSide),
//   방향표 없는 하나짜리 신호는 실행기가 (신호 번호, 회원)으로(exec/lib/wire.js coinDir). 열린 포지션은 그대로.
//   롱·숏 둘 다 칸(허브 배정 — 규칙 19)은 고른 쪽 판을 받는다(열린 포지션 방향 고정 heldFrom 다음). 수동 1차·컨트롤러 새 진입·수동 매수는 막지 않는다.
// 진실 소스는 실행기 회원 기록 맨 위 prefs(settings.json — 보안 규칙 17). 보고 회원 줄 v7 prefs { lev, levN, dir } → 허브 메모리 → /v1/ctl/members(그 동업자 범위)·
// 허브 롱·숏 배정(방향만)에만. 가격·잔고·UID 없음
export const PREF_LEV_MODES = Object.freeze(['auto', 'low', 'altlow', 'altlow2', 'high', 'manual']);
// 알트만 저레버의 비트 배율 — altlow(1)·altlow2(2)(대표 결정 2026-12-11 '버전 1은 40~50배, 버전 2는 30~40배 안에서 변동')
export const PREF_ALT_BTC_LEVS = Object.freeze({ altlow: Object.freeze({ clear: 50, cloudy: 45, storm: 40 }), altlow2: Object.freeze({ clear: 40, cloudy: 35, storm: 30 }) });
export const PREF_ALT_LEVS = Object.freeze({ clear: 30, cloudy: 25, storm: 20 }); // altlow·altlow2의 알트 배율(대표 결정 2026-12-11 '40배 빼고 30 25 20' — 저레버 low 표와 따로)
export const PREF_DIRS = Object.freeze(['auto', 'long', 'short', 'rand']);
// 신규 가입 기본값(대표 결정 2026-12-16 — 장 변동성이 커서 처음 등록하는 회원은 저레버로 시작, 기존 회원·다시 등록은 앞 값 그대로 — exec/lib/members.js)
export const NEW_MEMBER_PREFS = Object.freeze({ lev: 'low', levN: null, dir: 'auto' });
export const PREF_LEV_MANUAL_MIN = 5; // = follow-rules member.lev.min(늦은 회원 문턱 lateEntry가 덮는 범위)
export const PREF_LEV_MANUAL_MAX = 50; // = follow-rules member.lev.max(실행기 기본 배율 천장)
export const PREF_PRESET_KEYS = Object.freeze(['low', 'high']); // follow-rules autoRun.levPresets 칸
export const PREF_WX = Object.freeze(['clear', 'cloudy', 'storm']);
// 보고 회원 줄 v7 prefs 칸(실행기 report.js → 허브 exec-reports → 컨트롤러 목록) — levN은 manual일 때만 정수, 그 밖은 null
export const PREFS_KEYS = Object.freeze(['lev', 'levN', 'dir']);
// 컨트롤러 명령 prefs 인자 { lev: { mode } | { mode:'manual', value } | null(그대로), dir: 'auto'|'long'|'short'|'rand' | null(그대로) } — 둘 다 null은 받지 않음
export const CTL_PREFS_ARGS_KEYS = Object.freeze(['lev', 'dir']);
export const PREFS_DEFAULT = Object.freeze({ lev: 'auto', levN: null, dir: 'auto' });

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const exact = (o, keys) => isObj(o) && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
export const manualLevOk = (v) => Number.isInteger(v) && v >= PREF_LEV_MANUAL_MIN && v <= PREF_LEV_MANUAL_MAX;

// 디스크·기록에서 읽은 값 → 꼴 맞춘 사본(모르는 값은 auto — 닫힌 쪽 = 지금 그대로). 던지지 않음
export function normPrefs(p) {
  if (!isObj(p)) return { ...PREFS_DEFAULT };
  const manual = p.lev === 'manual' && manualLevOk(p.levN);
  const lev = manual ? 'manual' : PREF_LEV_MODES.includes(p.lev) && p.lev !== 'manual' ? p.lev : 'auto';
  return { lev, levN: manual ? p.levN : null, dir: PREF_DIRS.includes(p.dir) ? p.dir : 'auto' };
}
export const prefsDefault = (p) => {
  const n = normPrefs(p);
  return n.lev === 'auto' && n.dir === 'auto';
};
// 보고·목록 prefs 꼴(엄격) — 칸 정확히 셋, lev 낱말, levN은 manual이면 범위 안 정수·아니면 null, dir 낱말
export function prefsOk(p) {
  if (!exact(p, PREFS_KEYS) || !PREF_LEV_MODES.includes(p.lev) || !PREF_DIRS.includes(p.dir)) return false;
  return p.lev === 'manual' ? manualLevOk(p.levN) : p.levN === null;
}
// 컨트롤러 명령 인자 꼴(엄격) — 허브 /v1/ctl/cmd·실행기 checkCtlBody·앱 화면이 같이 씀
function levArgOk(l) {
  if (l === null) return true;
  if (exact(l, ['mode'])) return PREF_LEV_MODES.includes(l.mode) && l.mode !== 'manual';
  return exact(l, ['mode', 'value']) && l.mode === 'manual' && manualLevOk(l.value);
}
export function prefsArgsOk(a) {
  if (!exact(a, CTL_PREFS_ARGS_KEYS) || !levArgOk(a.lev) || !(a.dir === null || PREF_DIRS.includes(a.dir))) return false;
  return a.lev !== null || a.dir !== null;
}
// 앞 값 + 인자(null 칸은 그대로) → 새 값(꼴 맞춘 사본). 인자 꼴이 틀리면 앞 값 그대로
export function applyPrefsArgs(prev, a) {
  const p = normPrefs(prev);
  if (!prefsArgsOk(a)) return p;
  const lev = a.lev === null ? { lev: p.lev, levN: p.levN } : a.lev.mode === 'manual' ? { lev: 'manual', levN: a.lev.value } : { lev: a.lev.mode, levN: null };
  return { ...lev, dir: a.dir === null ? p.dir : a.dir };
}
// 그 회원 설정의 AI 신호 1차 배율 | null(auto — 부르는 쪽이 지금 길). tier = 그 종목 날씨 낱말(모르면 cloudy 칸), presets = follow-rules autoRun.levPresets(없으면 low·high도 null),
// symbol = 종목 낱말('BTC' — altlow·altlow2만 봄, 모르면 알트 표)
export function prefLevOf(prefs, tier, presets, symbol = null) {
  const p = normPrefs(prefs);
  if (p.lev === 'auto') return null;
  if (p.lev === 'manual') return p.levN;
  const btc = Object.hasOwn(PREF_ALT_BTC_LEVS, p.lev) ? PREF_ALT_BTC_LEVS[p.lev] : null;
  const t = isObj(presets) ? (btc ? (symbol === 'BTC' ? btc : PREF_ALT_LEVS) : presets[p.lev]) : null;
  if (!isObj(t)) return null;
  const v = PREF_WX.includes(tier) ? t[tier] : t.cloudy;
  return Number.isInteger(v) && v >= 1 ? v : null;
}
// 검사한 follow-rules → autoRun.levPresets { low, high }(칸마다 { clear, cloudy, storm }) | null(규칙·칸 없음) — 컨트롤러 시트의 숫자 줄
export function levPresetsOf(rules) {
  const p = isObj(rules) && isObj(rules.autoRun) ? rules.autoRun.levPresets : null;
  if (!isObj(p) || !PREF_PRESET_KEYS.every((k) => isObj(p[k]) && PREF_WX.every((w) => Number.isInteger(p[k][w])))) return null;
  return p;
}
// 그 회원이 고른 방향이 이 신호 방향과 반대인가(long·short 신호만 — pass는 그대로). auto·rand는 막지 않음
export function prefBlocks(prefs, dir) {
  const d = normPrefs(prefs).dir;
  return (dir === 'long' || dir === 'short') && (d === 'long' || d === 'short') && d !== dir;
}
