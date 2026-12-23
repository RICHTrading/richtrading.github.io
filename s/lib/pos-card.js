// 오토 모드 포지션 카드(2026-12-02 대표 요청) — 순수 함수, 글자·숫자만(그리기는 modes/trade-server-orders.js).
// ① 거래소처럼 금액: 증거금 = 수량 × 평단 ÷ 배율(격리 처음 증거금), 포지션 규모 = 수량 × 지금가(모르면 평단), 미실현 손익 = 방향 × (지금가 − 평단) × 수량 — USDT.
//    수량은 휴대폰이 거래소에서 읽은 포지션(오렌지엑스 WS — size)이 먼저, 없으면(투빗 회원·읽기 전) 서버 장부 수량(매매 줄 v5 pos.qty — 계약 rev 12)
// ② 프로 거미줄 진행(매매 줄 v5 pos.ladder): 칸 수·찬 칸·첫 칸 대비 평단 %(롱은 평단이 낮을수록, 숏은 높을수록 유리)·5분 시한 남은 시간(도는 동안만),
//    끝나면 한 줄 요약 '거미줄 10/10칸 · 평단 0.4% 유리'. 평단 %는 거미줄 칸 체결 평균가(pos.ladder.avg — 2·3·4차가 섞이지 않음)로, 없으면 1차 매매의 평단으로
// 가격은 회원 자기 평단·체결가·지금가뿐 — 손절 발동가·청산가·남은 거리는 재료에도 없다(보안 규칙 17·18)
import { fmtUsdt } from './auto-view.js';

export const PC_TEXT = Object.freeze({
  margin: '증거금',
  size: '포지션 규모',
  ladder: (done, cells) => `거미줄 ${done}/${cells}칸`,
  left: (mmss) => `${mmss} 남음`,
  closing: '마무리 중',
  same: '평단 그대로',
  gain: (abs, good) => `평단 ${abs}% ${good ? '유리' : '불리'}`,
  sep: ' · ',
});

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const pos0 = (v) => fin(v) && v > 0;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const dirOf = (t) => (t && t.side === 'short' ? -1 : 1);

// 금액 칸 글자 — 부호 없는 USDT(증거금·포지션 규모), 모르면 –
export const amtText = (v) => (pos0(v) ? (fmtUsdt(v) || '–').replace(/^\+/, '') : '–');

// 수량: 휴대폰 포지션 size(부호는 방향 — 절댓값) → 서버 장부 pos.qty → null
export function posQty(t, size = null) {
  if (fin(size) && size !== 0) return Math.abs(size);
  const p = t && isObj(t.pos) ? t.pos : null;
  return p && pos0(p.qty) ? p.qty : null;
}

// 매매 하나의 금액(숫자 | null). px = 지금가(셸 실시간 시세), size = 휴대폰 포지션 수량
export function posAmounts(t, { px = null, size = null } = {}) {
  const avg = t && pos0(t.avg) ? t.avg : null;
  const lev = t && Number.isInteger(t.lev) && t.lev > 0 ? t.lev : null;
  const cur = pos0(px) ? px : null;
  const qty = posQty(t, size);
  const dir = dirOf(t);
  return {
    qty,
    margin: qty && avg && lev ? (qty * avg) / lev : null,
    notional: qty && (cur || avg) ? qty * (cur || avg) : null,
    upl: qty && avg && cur ? dir * (cur - avg) * qty : null,
    pct: avg && lev && cur ? dir * (cur / avg - 1) * lev * 100 : null,
  };
}

// 남은 시간 m:ss(0 아래는 0:00)
export function fmtLeft(ms) {
  const s = fin(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// 첫 칸 대비 평단 % 글자 — 0.1% 이상은 소수 둘째, 아래는 셋째 자리(끝 0 지움)
function gainText(pct) {
  if (!fin(pct)) return null;
  const a = Math.abs(pct);
  const s = a.toFixed(a >= 0.1 ? 2 : 3).replace(/\.?0+$/, '');
  if (s === '0') return PC_TEXT.same;
  return PC_TEXT.gain(s, pct > 0);
}

// 거미줄 진행 모델 | null(거미줄 없는 매매). now = 허브 시각으로 맞춘 지금(ms — 부르는 쪽이 허브·휴대폰 시계 차이를 보정)
export function ladderModel(t, { now = Date.now() } = {}) {
  const L = t && isObj(t.pos) && isObj(t.pos.ladder) ? t.pos.ladder : null;
  if (!L || !Number.isInteger(L.cells) || L.cells < 1 || !Number.isInteger(L.done)) return null;
  const done = Math.max(0, Math.min(L.cells, L.done));
  const run = Number.isSafeInteger(L.until);
  const lavg = pos0(L.avg) ? L.avg : t.stage === 1 && pos0(t.avg) ? t.avg : null;
  const pct = pos0(t.first) && lavg ? ((dirOf(t) * (t.first - lavg)) / t.first) * 100 : null;
  const gain = gainText(pct);
  const leftMs = run ? L.until - now : null;
  const cellsText = PC_TEXT.ladder(done, L.cells);
  return {
    run, cells: L.cells, done, cellsText,
    gainText: gain, gainTone: gain === null || gain === PC_TEXT.same ? null : pct > 0 ? 'good' : 'bad',
    leftMs, timeText: run ? (leftMs > 0 ? PC_TEXT.left(fmtLeft(leftMs)) : PC_TEXT.closing) : null,
    summary: [cellsText, gain].filter(Boolean).join(PC_TEXT.sep),
  };
}
