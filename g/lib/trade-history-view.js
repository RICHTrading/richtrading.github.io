// 매매 내역 창 상세·분석(2026-12-01 — 시안 승인 '괜찮네'): 끝난 서버 매매 줄(허브 /v1/member/server/state trades — 이 회원 것만)로
// ① 줄 상세(체결 자리·거미줄 진입·체결 순서·날씨·배율·보유 시간·결과) ② 위 요약 칸 둘(평균 수익·평균 보유) ③ 누적 수익 ④ 매매 분석 카드(몇 차에서 끝났나·롱 · 숏·
// 날씨별 수익·거미줄 진입)을 만든다 — 순수 함수, 글자·숫자만(그리기는 screens/trade-history.js).
// 재료: 매매 줄 v4 hist(계약 rev 11 — 실행기 장부의 체결 줄·거미줄 칸·날씨 낱말·끝 방식 낱말). 옛 줄(hist 없음)은 체결 순서·차트 없이 사실 줄만.
// 가격은 회원 자기 평단·체결가·정리가뿐 — 손절 발동가·청산가·남은 거리는 재료에도 없다(보안 규칙 18). 금액은 회원 USDT 손익(거래 비용 제외 — 숫자만)
import { fmtHM, fmtPrice, fmtPct, fmtUsdt } from './auto-view.js';

export const HV_TEXT = Object.freeze({
  wx: Object.freeze({ clear: '맑음', cloudy: '흐림', storm: '폭풍' }),
  end: Object.freeze({ tp: '익절', sl: '자동 손절', close: '정리' }),
  exitTag: (end) => (end === 'tp' ? '익절' : '정리'),
  cells: (a, b) => (a === b ? `${a}칸` : `${a}~${b}칸`),
  stage: (n) => `${n}차`,
  first: '1차',
  add: '추가',
  ladderCell: '거미줄',
  lev: (n) => `${n}×`,
  hold: (min) => {
    if (!(typeof min === 'number' && Number.isFinite(min) && min >= 0)) return null;
    const m = Math.round(min);
    if (m < 1) return '1분 안';
    if (m < 60) return `${m}분`;
    const h = Math.floor(m / 60);
    return m % 60 ? `${h}시간 ${m % 60}분` : `${h}시간`;
  },
  filledCells: (done, cells) => `${done} / ${cells}칸`,
  firstGain: (pct) => `${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(3)}% ${pct >= 0 ? '유리' : '불리'}`,
  withAdds: '추가 진입 포함',
  firstAvgKey: '첫 칸 → 평단',
  ladderAvgKey: '첫 칸 → 거미줄 평단', // 2차 이상 간 판(추가 진입 몫 뺀 거미줄 칸만의 평단 — 2026-12-08)
  wxLev: (wx, lev) => `${wx} · ${lev}×`,
  result: (endWord, pct, usdt) => [endWord, pct, usdt].filter(Boolean).join(' · '),
  // 거미줄 끝 낱말(실행기 장부 ladder.end — exec/lib/dca-path.js LADDER_ENDS·ladderSeal 줄 상태 낱말) → 끝난 까닭. waitMin = 거미줄 시한(분 — 규칙 pro-rules ladder.waitSec)
  ladderEnd: (end, waitMin) => {
    const at = Number.isFinite(waitMin) && waitMin > 0 ? `${waitMin}분 뒤` : '시한에';
    const W = {
      all: '칸 다 참',
      deadline: `${at} 평단보다 불리 — 남은 칸 다 채움`,
      deadline_skip: `${at} 평단보다 유리 — 더 안 삼`,
      favor: '유리하게 움직여 일찍 끝냄',
      flip: '반대 신호',
      auto_off: '오토 모드 끔',
      pro_off: '프로 꺼짐',
      signal_off: '신호 멈춤',
      mode: '서버 멈춤',
      stopped: '서버 멈춤',
      restart: '서버 다시 켬',
      sl: '자동 손절 감시',
      reduced: '줄임',
      low_balance: '잔고 부족',
      below_min: '최소 수량 미달',
      rejected: '거래소 거절',
      unclear: '결과 확인 중',
      stale: '시간 지남',
    };
    return Object.hasOwn(W, end) ? W[end] : '매매가 먼저 끝남';
  },
  // 요약 칸·누적 곡선·분석 카드
  avgPct: '평균 수익',
  avgPctSub: '판당 증거금 기준',
  avgHold: '평균 보유',
  longest: (h) => `가장 길게 ${h}`,
  curveHead: '누적 수익',
  curveEnd: (usdt, n) => `${usdt} · ${n}판`,
  n: (k) => `${k}판`,
  stageBar: (k, pct) => `${k}판 · ${pct}%`,
  sideBar: (k, usdt) => `${k}판 · ${usdt}`,
  long: '롱',
  short: '숏',
  ladderAvg: (done, cells) => (cells ? `${done} / ${cells}칸` : `${done}칸`),
  marginGain: (pct) => `${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(2)}%`,
});

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const usdtPlain = (u) => (u ? u.replace(/ USDT$/, '') : null);
const histOf = (t) => (t && t.hist && typeof t.hist === 'object' && Array.isArray(t.hist.fills) ? t.hist : null);
// 끝난 매매의 차수 = 가장 깊이 간 차수(2026-12-22 요청): 절반 덜기는 장부 차수를 하나씩 내리므로(실행기 demoteAfterReduce) 체결 줄의 차수까지 봄.
// hist가 없는 옛 줄은 장부 차수 그대로
export function peakStageOf(t) {
  const h = histOf(t);
  const seen = h ? h.fills.map((f) => f.stage).filter(Number.isInteger) : [];
  return seen.length && Number.isInteger(t.stage) ? Math.max(t.stage, ...seen) : t.stage;
}
const holdMinOf = (t) => (fin(t.openedAt) && fin(t.closedAt) && t.closedAt >= t.openedAt ? (t.closedAt - t.openedAt) / 60000 : null);
const sideDir = (side) => (side === 'short' ? -1 : 1);
// 첫 칸 체결가 → 평단이 회원에게 유리한 % (롱: 평단이 낮을수록, 숏: 높을수록)
const gainPct = (side, first, avg) => (fin(first) && first > 0 && fin(avg) && avg > 0 ? ((sideDir(side) * (first - avg)) / first) * 100 : null);
// 거미줄 평단(2026-12-08 요청 '2차 이상도'): 1차에서 끝난 판은 장부 평단 그대로, 2차 이상 간 판은 첫 칸·거미줄 칸 체결 줄만으로 —
// 칸마다 증거금이 같아 수량 ∝ 칸 수 ÷ 체결가 → 평단 = Σ칸 ÷ Σ(칸 ÷ 가격). 칸 수를 모르는 줄이 하나라도 있으면 null(그 판은 셈에서 뺌)
function ladderAvgOf(t, h) {
  if (t.stage === 1) return fin(t.avg) && t.avg > 0 ? t.avg : null;
  let c = 0;
  let w = 0;
  for (const f of h.fills) {
    if (f.kind !== 'e' && f.kind !== 'l') continue;
    if (!Number.isInteger(f.cells) || f.cells < 1 || !fin(f.px) || f.px <= 0) return null;
    c += f.cells;
    w += f.cells / f.px;
  }
  return c > 0 && w > 0 ? c / w : null;
}

// 체결 줄 → 화면 줄 { time, tag, px, p, cls } (cls: in 1차·거미줄 칸, deep 2·3·4차·추가, out 정리)
function fillRows(t, h, end) {
  const rows = [];
  let cum = 0;
  for (const f of h ? h.fills : []) {
    let tag;
    if (f.kind === 'e' || f.kind === 'l') {
      if (f.kind === 'e' && f.cells > 1) { // 첫 칸 몫이 나머지보다 큰 거미줄(2026-12-10) — cells는 평단 셈의 몫(배수)일 뿐 칸은 하나
        tag = HV_TEXT.first;
        cum += 1;
      } else if (Number.isInteger(f.cells)) {
        tag = HV_TEXT.cells(cum + 1, cum + f.cells);
        cum += f.cells;
      } else tag = f.kind === 'e' ? HV_TEXT.first : HV_TEXT.ladderCell;
    } else if (f.kind === 'd') tag = HV_TEXT.stage(f.stage);
    else tag = HV_TEXT.add;
    rows.push({ time: fmtHM(f.at), tag, px: fmtPrice(f.px), p: f.px, cls: f.kind === 'e' || f.kind === 'l' ? 'in' : 'deep' });
  }
  if (h && fin(t.exit) && t.exit > 0 && fin(t.closedAt)) rows.push({ time: fmtHM(t.closedAt), tag: HV_TEXT.exitTag(end), px: fmtPrice(t.exit), p: t.exit, cls: 'out' });
  return rows;
}

// 끝난 매매 한 줄의 상세. opts.waitMin = 거미줄 시한(분)
export function tradeDetail(t, { waitMin = null } = {}) {
  const h = histOf(t);
  const end = h && h.end ? h.end : null;
  const fills = fillRows(t, h, end);
  const L = h && h.ladder ? h.ladder : null;
  const facts = [];
  let ladder = null;
  if (L) {
    ladder = { cells: L.cells, done: L.done };
    facts.push(['찬 칸', HV_TEXT.filledCells(L.done, L.cells)], ['끝난 까닭', HV_TEXT.ladderEnd(L.end, waitMin)]);
    const f0 = h.fills.find((f) => f.kind === 'e');
    const g = gainPct(t.side, f0 ? f0.px : t.first, ladderAvgOf(t, h));
    const k = t.stage > 1 ? HV_TEXT.ladderAvgKey : HV_TEXT.firstAvgKey;
    if (g !== null) facts.push([k, HV_TEXT.firstGain(g), g >= 0 ? 'good' : 'bad']);
    else if (t.stage > 1) facts.push([k, HV_TEXT.withAdds, null]);
  }
  const wx = h && h.wx ? HV_TEXT.wx[h.wx] : null;
  if (Number.isInteger(t.lev)) facts.push(wx ? ['날씨 · 배율', HV_TEXT.wxLev(wx, t.lev)] : ['배율', HV_TEXT.lev(t.lev)]);
  const hold = HV_TEXT.hold(holdMinOf(t));
  if (hold) facts.push(['보유 시간', hold]);
  const res = HV_TEXT.result(end ? HV_TEXT.end[end] : null, fmtPct(t.resultPct), fmtUsdt(t.pnlUsdt));
  if (res) facts.push(['결과', res, fin(t.pnlUsdt) ? (t.pnlUsdt > 0 ? 'good' : 'bad') : null]);
  const chart = fills.length >= 2 && fin(t.avg) && t.avg > 0 ? { avg: t.avg, avgText: `평단 ${fmtPrice(t.avg)}`, points: fills.map((f) => ({ p: f.p, cls: f.cls })) } : null;
  return { full: !!h, chart, ladder, facts: facts.map(([k, v, tone]) => ({ k, v, tone: tone || null })), fills };
}

// 요약 칸 둘(평균 수익·평균 보유)·누적 수익 곡선·분석 카드. closed = 끝난 실제 매매(리허설·초기화 앞 뺌 — follow-view tradeHistoryView가 거른 것)
export function historyAnalysis(closed) {
  const list = Array.isArray(closed) ? closed : [];
  const pcts = list.map((t) => t.resultPct).filter(fin);
  const holds = list.map(holdMinOf).filter((v) => v !== null);
  const known = list.filter((t) => fin(t.pnlUsdt)).sort((a, b) => (a.closedAt ?? a.openedAt) - (b.closedAt ?? b.openedAt));
  let acc = 0;
  const pts = [0, ...known.map((t) => { acc = Math.round((acc + t.pnlUsdt) * 100) / 100; return acc; })];
  const avgPct = pcts.length ? fmtPct(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null;
  const hAvg = holds.length ? HV_TEXT.hold(holds.reduce((a, b) => a + b, 0) / holds.length) : null;
  const hMax = holds.length ? HV_TEXT.hold(Math.max(...holds)) : null;
  // 몇 차에서 끝났나 — 1~4차(4 넘는 값은 4차, 0·모름은 뺌)
  const staged = list.filter((t) => Number.isInteger(t.stage) && t.stage >= 1);
  const st = [1, 2, 3, 4].map((n) => staged.filter((t) => Math.min(4, t.stage) === n).length);
  const stages = staged.length ? st.map((k, i) => ({ label: HV_TEXT.stage(i + 1), v: k, text: HV_TEXT.stageBar(k, Math.round((k / staged.length) * 100)), tone: null })) : null;
  const sumOf = (a) => Math.round(a.reduce((s, t) => s + t.pnlUsdt, 0) * 100) / 100;
  const toneOf = (v) => (v > 0 ? 'good' : v < 0 ? 'bad' : null);
  const sides = known.length ? [['long', HV_TEXT.long], ['short', HV_TEXT.short]].map(([k, label]) => {
    const a = known.filter((t) => t.side === k);
    const s = sumOf(a);
    return { label, v: Math.abs(s), text: HV_TEXT.sideBar(a.length, usdtPlain(fmtUsdt(s)) || '0.00'), tone: toneOf(s) };
  }) : null;
  const wxKnown = known.filter((t) => histOf(t) && t.hist.wx);
  const wx = wxKnown.length ? ['clear', 'cloudy', 'storm'].map((w) => {
    const s = sumOf(wxKnown.filter((t) => t.hist.wx === w));
    return { label: HV_TEXT.wx[w], v: Math.abs(s), text: fmtUsdt(s) || '0.00 USDT', tone: toneOf(s) };
  }) : null;
  const lad = list.filter((t) => histOf(t) && t.hist.ladder);
  let ladder = null;
  if (lad.length) {
    const done = lad.reduce((a, t) => a + t.hist.ladder.done, 0) / lad.length;
    const cellsSet = new Set(lad.map((t) => t.hist.ladder.cells));
    const gains = lad.filter((t) => Number.isInteger(t.stage) && t.stage >= 1 && Number.isInteger(t.lev)).map((t) => {
      const f0 = t.hist.fills.find((f) => f.kind === 'e');
      const g = gainPct(t.side, f0 ? f0.px : t.first, ladderAvgOf(t, t.hist));
      return g === null ? null : g * t.lev;
    }).filter((v) => v !== null);
    // 거미줄로 본 이득(2026-12-03 요청 — 배율 적용 복리): 판마다 (첫 칸 → 평단 유리 % × 배율)을 증거금 수익률로 보고 차례로 곱함
    const g = gains.length ? (gains.reduce((a, b) => a * (1 + b / 100), 1) - 1) * 100 : null;
    ladder = {
      cells: HV_TEXT.ladderAvg(done.toFixed(1), cellsSet.size === 1 ? [...cellsSet][0] : null),
      gain: g === null ? null : HV_TEXT.marginGain(g), gainTone: g === null ? null : g >= 0 ? 'good' : 'bad',
    };
  }
  return {
    avgPct, avgHold: hAvg, longest: hMax,
    curve: known.length ? { points: pts, end: HV_TEXT.curveEnd(fmtUsdt(acc) || '0.00 USDT', known.length), tone: toneOf(acc) } : null,
    stages, sides, wx, ladder,
  };
}
