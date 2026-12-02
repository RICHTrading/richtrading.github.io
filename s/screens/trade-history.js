// '매매 내역' 창(2026-10-23 요청 ③·⑦ — 상단 띠 '📄 가이드'와 이벤트 칩 사이 버튼). 자동매매 서버 매매(허브 /v1/member/server/state trades —
// 이 회원 것만)를 follow-view tradeHistoryView로 요약: 승률(최근 24시간·전체) · 수익금 합계(USDT — 밑의 '거래 비용 제외' 줄은 2026-11-10 요청으로 뺌) · 승·패 · 열린 포지션 · 끝난 매매 목록
// (종목·방향·진입·정리·%·USDT — 프로 회원은 종목·방향·배율·차수·평단·정리·%·USDT). PC판(동업자판)은 실매매 기록·성과 화면이 없어(📊 성적표는 가상 판정 통계) 이 꼴은 우리 것.
// 원웨이 안내 창(hedge-guide.js)과 같은 방식 — .ui-modal 하나를 body에, 닫기는 [닫기]·바깥 누름·Esc, 열린 동안 html.history-open, 초점 되돌림.
// 열린 동안 서버 상태가 바뀌면 update(view)로 다시 그린다. DOM은 createElement·textContent만(CSP).
// 2026-12-01(시안 승인 '괜찮네' — 2026-12-02 요청으로 프로 회원(view.pro)만, 일반 회원은 그 전 꼴): 끝난 매매 줄에 배율·차수, 줄을 누르면 아래로 상세(체결 자리·거미줄 진입·체결 순서·날씨·배율·보유 시간·결과),
// 위 칸에 평균 수익·평균 보유, 누적 수익 곡선, 맨 아래 매매 분석(몇 차에서 끝났나·롱 · 숏·날씨별 수익·거미줄 진입) — 재료는 lib/trade-history-view.js.
// 그림은 SVG 속성만(style 속성 없음 — 색은 app.css 클래스). 가격은 회원 자기 평단·체결가·정리가뿐(손절·청산 가격·남은 거리 없음 — 보안 규칙 18)
import { fmtUsdt } from '../lib/auto-view.js';
import { HV_TEXT } from '../lib/trade-history-view.js';

export const HISTORY_TEXT = Object.freeze({
  button: '📊 매매 내역',
  buttonShort: '📊 내역',
  title: '매매 내역',
  pro: 'PRO', // 프로 모드 켜진 회원이면 제목 옆 배지(2026-11-30 요청)
  rateDay: '승률 (최근 24시간)',
  rateAll: '승률 (전체)',
  sum: '수익금 합계',
  count: '거래 수',
  rate: (r) => (r == null ? '-' : `${r}%`),
  wl: (w, l) => `${w}승 ${l}패`,
  openHead: '열린 포지션',
  openNone: '열린 포지션 없음',
  openLine: (o) => `${o.symbol} ${o.side} ${o.lev}× · ${o.stage}차${o.avg ? ` · 평단 ${o.avg}` : ''}`,
  doneHead: '끝난 매매',
  doneNone: '끝난 매매 없음',
  cols: ['종목', '방향', '진입', '정리', '%', 'USDT'], // 일반 회원 — a5b1c05 전 꼴 그대로(2026-12-02 요청)
  // 프로 회원만(2026-12-01 시안 승인 → 2026-12-02 프로 전용): 배율·차수 칸, '진입' → '평단'(그 줄 값이 평단), 줄을 누르면 아래로 상세
  proCols: ['종목', '방향', '배율', '차수', '평단', '정리', '%', 'USDT'],
  tip: '줄을 누르면 그 매매가 어떻게 들어가고 나왔는지 펼쳐집니다.',
  stageOf: (n) => `${n}차까지`,
  chartHead: '체결 자리',
  ladderHead: '거미줄 진입',
  factsHead: '매매 정보',
  fillsHead: '체결 순서',
  partial: '체결 순서는 새로 끝난 매매부터 보입니다.',
  analysisHead: '매매 분석',
  stagesCard: '몇 차에서 끝났나',
  stagesSub: '1차에서 끝나면 추가 진입 없이 익절한 판입니다.',
  sidesCard: '롱 · 숏',
  wxCard: '날씨별 수익',
  ladderCard: '거미줄 진입',
  ladderCellsSub: '판마다 평균으로 찬 칸',
  ladderGainSub: '첫 칸보다 좋아진 평단 — 증거금 기준(1차에서 끝난 판만)',
  close: '닫기',
});
export const HISTORY_OPEN_CLASS = 'history-open';
const rootOf = (doc) => (doc && doc.documentElement && doc.documentElement.classList ? doc.documentElement : null);
const usdtPlain = (u) => (u ? u.replace(/ USDT$/, '') : '-');

// 새 꼴(배율·차수·평단 칸·줄 상세·평균 수익·평균 보유·누적 수익·매매 분석·안내 줄)은 프로 회원만(2026-12-02 요청 — view.pro, 제목 PRO 배지와 같은 판정).
// 일반 회원은 a5b1c05 전 꼴 그대로(fillPlain). 보기 모델(tradeHistoryView — detail·analysis 포함)은 둘 다 같고 화면만 다르다
function fill(doc, body, v, ui = { openIds: new Set() }) {
  if (v && v.pro === true) fillPro(doc, body, v, ui);
  else fillPlain(doc, body, v);
}
const mkEl = (doc) => (tag, cls, text) => {
  const n = doc.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const mkStat = (el) => (k, val, sub) => {
  const d = el('div', 'hist-stat');
  d.append(el('span', 'hist-k', k), el('b', 'hist-v', val));
  if (sub) d.append(el('span', 'hist-sub', sub));
  return d;
};

// 일반 회원 — 승률 둘·수익금 합계·거래 수 · 열린 포지션 · 끝난 매매 표(종목·방향·진입·정리·%·USDT) — a5b1c05 전과 같은 DOM
function fillPlain(doc, body, v) {
  const T = HISTORY_TEXT;
  const el = mkEl(doc);
  const stat = mkStat(el);
  const sumText = v.all.win + v.all.loss > 0 ? usdtPlain(fmtUsdt(v.sum)) : '-';
  const grid = el('div', 'hist-stats');
  grid.append(
    stat(T.rateDay, T.rate(v.day.rate), T.wl(v.day.win, v.day.loss)),
    stat(T.rateAll, T.rate(v.all.rate), T.wl(v.all.win, v.all.loss)),
    stat(T.sum, sumText === '-' ? '-' : `${sumText} USDT`),
    stat(T.count, String(v.all.win + v.all.loss), T.wl(v.all.win, v.all.loss)),
  );
  const openBox = el('section', 'hist-open');
  openBox.append(el('h3', 'hist-h', T.openHead));
  if (v.open.length) {
    const ol = el('ol', 'hist-open-list');
    for (const o of v.open) ol.append(el('li', 'hist-open-item', T.openLine(o)));
    openBox.append(ol);
  } else openBox.append(el('p', 'hist-none', T.openNone));
  const doneBox = el('section', 'hist-done');
  doneBox.append(el('h3', 'hist-h', T.doneHead));
  if (v.done.length) {
    const table = el('table', 'hist-table');
    const head = el('tr', null);
    for (const c of T.cols) head.append(el('th', null, c));
    const thead = el('thead', null);
    thead.append(head);
    const tbody = el('tbody', null);
    for (const d of v.done) {
      const tr = el('tr', d.win === true ? 'win' : d.win === false ? 'loss' : null);
      for (const c of [d.symbol, d.side, d.entry || '-', d.exit || '-', d.pct || '-', usdtPlain(d.usdt)]) tr.append(el('td', null, c));
      tbody.append(tr);
    }
    table.append(thead, tbody);
    doneBox.append(table);
  } else doneBox.append(el('p', 'hist-none', T.doneNone));
  body.replaceChildren(grid, openBox, doneBox);
}

// 프로 회원 — ui = 창이 열린 동안의 화면 상태 { openIds } — 펼친 줄(매매 id)은 서버 상태가 바뀌어 다시 그려도 펼친 채로
function fillPro(doc, body, v, ui) {
  const T = HISTORY_TEXT;
  const el = mkEl(doc);
  const stat = mkStat(el);
  const A = v.analysis || null;
  const sumText = v.all.win + v.all.loss > 0 ? usdtPlain(fmtUsdt(v.sum)) : '-';
  const grid = el('div', 'hist-stats');
  grid.append(
    stat(T.rateDay, T.rate(v.day.rate), T.wl(v.day.win, v.day.loss)),
    stat(T.rateAll, T.rate(v.all.rate), T.wl(v.all.win, v.all.loss)),
    stat(T.sum, sumText === '-' ? '-' : `${sumText} USDT`),
    stat(T.count, String(v.all.win + v.all.loss), T.wl(v.all.win, v.all.loss)),
  );
  // 시안 새 칸 둘(평균 수익·평균 보유)과 누적 수익 곡선 — 끝난 매매가 있을 때만
  if (A && A.avgPct) grid.append(stat(HV_TEXT.avgPct, A.avgPct, HV_TEXT.avgPctSub));
  if (A && A.avgHold) grid.append(stat(HV_TEXT.avgHold, A.avgHold, A.longest ? HV_TEXT.longest(A.longest) : null));
  const parts = [grid];
  if (A && A.curve) parts.push(curveBox(doc, el, A.curve));
  const openBox = el('section', 'hist-open');
  openBox.append(el('h3', 'hist-h', T.openHead));
  if (v.open.length) {
    const ol = el('ol', 'hist-open-list');
    for (const o of v.open) ol.append(el('li', 'hist-open-item', T.openLine(o)));
    openBox.append(ol);
  } else openBox.append(el('p', 'hist-none', T.openNone));
  const doneBox = el('section', 'hist-done hist-done-pro');
  doneBox.append(el('h3', 'hist-h', T.doneHead));
  if (v.done.length) {
    doneBox.append(el('p', 'hist-tip', T.tip));
    const table = el('table', 'hist-table hist-table-pro');
    const head = el('tr', null);
    for (const c of T.proCols) head.append(el('th', null, c));
    const thead = el('thead', null);
    thead.append(head);
    const tbody = el('tbody', null);
    const seen = new Set();
    for (const d of v.done) {
      const id = typeof d.id === 'string' ? d.id : null;
      if (id) seen.add(id);
      const tr = el('tr', `hist-row${d.win === true ? ' win' : d.win === false ? ' loss' : ''}`);
      tr.tabIndex = 0;
      const cells = [d.symbol, d.side, null, null, d.entry || '-', d.exit || '-', d.pct || '-', usdtPlain(d.usdt)];
      cells.forEach((c, j) => {
        const td = el('td', null, j === 2 || j === 3 ? null : c);
        if (j === 2) td.textContent = Number.isInteger(d.lev) ? HV_TEXT.lev(d.lev) : '-';
        if (j === 3) td.append(stageCells(el, d.stage), Number.isInteger(d.stage) ? ` ${HV_TEXT.stage(d.stage)}` : ' -');
        tr.append(td);
      });
      const dtr = el('tr', 'hist-detail');
      const dtd = el('td', null);
      dtd.colSpan = T.proCols.length;
      dtr.append(dtd);
      const show = (open) => {
        if (open && !dtd.children.length && d.detail) dtd.append(detailBox(doc, el, d.detail));
        dtr.hidden = !open;
        tr.classList.toggle('open', open);
        tr.setAttribute('aria-expanded', String(open));
      };
      show(!!id && ui.openIds.has(id));
      const toggle = () => {
        const open = dtr.hidden;
        if (id) {
          if (open) ui.openIds.add(id);
          else ui.openIds.delete(id);
        }
        show(open);
      };
      tr.addEventListener('click', () => toggle());
      tr.addEventListener('keydown', (e) => {
        if (e && (e.key === 'Enter' || e.key === ' ')) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          toggle();
        }
      });
      tbody.append(tr, dtr);
    }
    for (const id of [...ui.openIds]) if (!seen.has(id)) ui.openIds.delete(id); // 목록에서 빠진 매매는 잊음
    table.append(thead, tbody);
    const scroll = el('div', 'hist-scroll');
    scroll.append(table);
    doneBox.append(scroll);
  } else doneBox.append(el('p', 'hist-none', T.doneNone));
  parts.push(openBox, doneBox);
  if (A && (A.stages || A.sides || A.wx || A.ladder)) parts.push(analysisBox(doc, el, A));
  body.replaceChildren(...parts);
}

// ── SVG(속성만 — style 속성 없음, 색은 app.css 클래스) ──
const NS = 'http://www.w3.org/2000/svg';
function svgEl(doc, tag, attrs = {}, cls = null) {
  const n = typeof doc.createElementNS === 'function' ? doc.createElementNS(NS, tag) : doc.createElement(tag);
  for (const [k, val] of Object.entries(attrs)) n.setAttribute(k, String(val));
  if (cls) n.setAttribute('class', cls);
  return n;
}
const r1 = (x) => Math.round(x * 10) / 10;

// 차수 칸 넷(그 매매가 간 차수만큼 켜짐) — 시안 .stage
function stageCells(el, n) {
  const s = el('span', 'hist-stage');
  for (let i = 1; i <= 4; i += 1) s.append(el('i', Number.isInteger(n) && i <= n ? 'on' : null));
  if (Number.isInteger(n)) s.setAttribute('title', HISTORY_TEXT.stageOf(n));
  return s;
}

// 누적 수익 곡선(오래된 매매부터 — 0에서 시작)
function curveBox(doc, el, c) {
  const box = el('div', 'hist-curve');
  const head = el('div', 'hist-curve-head');
  head.append(el('span', null, HV_TEXT.curveHead), el('span', `hist-num${c.tone ? ` ${c.tone}` : ''}`, c.end));
  const W = 320;
  const H = 64;
  const pad = 4;
  const pts = c.points;
  const lo = Math.min(...pts);
  const hi = Math.max(...pts);
  const r = hi - lo || 1;
  const xy = pts.map((p, i) => [r1(pad + (pts.length > 1 ? i / (pts.length - 1) : 0) * (W - pad * 2)), r1(H - pad - ((p - lo) / r) * (H - pad * 2))]);
  const svg = svgEl(doc, 'svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': HV_TEXT.curveHead }, 'hist-curve-svg');
  for (let i = 1; i < 4; i += 1) svg.append(svgEl(doc, 'line', { x1: 0, x2: W, y1: (H / 4) * i, y2: (H / 4) * i }, 'hist-grid'));
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('');
  const last = xy[xy.length - 1];
  svg.append(svgEl(doc, 'path', { d: `${d}L${last[0]},${H}L${xy[0][0]},${H}Z` }, 'hist-curve-area'));
  svg.append(svgEl(doc, 'path', { d, 'vector-effect': 'non-scaling-stroke' }, 'hist-curve-line'));
  box.append(head, svg);
  return box;
}

// 줄 상세 — 체결 자리(차트)·거미줄 진입(칸)·사실 줄·체결 순서
function detailBox(doc, el, det) {
  const T = HISTORY_TEXT;
  const box = el('div', 'hist-det');
  if (det.chart) {
    const ch = el('div', 'hist-chart');
    ch.append(el('h4', 'hist-h4', T.chartHead), priceChart(doc, det.chart));
    box.append(ch);
  }
  const info = el('div', 'hist-info');
  if (det.ladder) {
    info.append(el('h4', 'hist-h4', T.ladderHead));
    const lad = el('div', 'hist-ladder');
    for (let i = 1; i <= det.ladder.cells; i += 1) lad.append(el('i', i <= det.ladder.done ? 'on' : null));
    info.append(lad);
  } else info.append(el('h4', 'hist-h4', T.factsHead));
  const dl = el('dl', 'hist-facts');
  for (const f of det.facts) dl.append(el('dt', null, f.k), el('dd', f.tone, f.v));
  info.append(dl);
  if (det.fills.length) {
    info.append(el('h4', 'hist-h4', T.fillsHead));
    const ul = el('ul', 'hist-fills');
    for (const f of det.fills) {
      const li = el('li', `hist-fill ${f.cls}`);
      li.append(el('span', 'hist-fill-t', f.time), el('span', 'hist-fill-tag', f.tag), el('span', 'hist-fill-p', f.px || '-'));
      ul.append(li);
    }
    info.append(ul);
  }
  if (!det.full) info.append(el('p', 'hist-none', T.partial));
  box.append(info);
  return box;
}

// 체결 자리 — 체결 차례(가로)·체결가(세로), 평단 점선
function priceChart(doc, c) {
  const W = 320;
  const H = 150;
  const ps = [...c.points.map((p) => p.p), c.avg];
  const lo = Math.min(...ps);
  const hi = Math.max(...ps);
  const r = hi - lo || 1;
  const Y = (p) => r1(16 + (1 - (p - lo) / r) * 116);
  const X = (i) => r1(16 + (c.points.length > 1 ? i / (c.points.length - 1) : 0) * 270);
  const svg = svgEl(doc, 'svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': HISTORY_TEXT.chartHead }, 'hist-chart-svg');
  svg.append(svgEl(doc, 'line', { x1: 0, x2: W, y1: Y(c.avg), y2: Y(c.avg) }, 'hist-avg'));
  const lbl = svgEl(doc, 'text', { x: W - 4, y: Math.max(10, Y(c.avg) - 4), 'text-anchor': 'end' }, 'hist-avg-lbl');
  lbl.textContent = c.avgText;
  svg.append(lbl);
  svg.append(svgEl(doc, 'path', { d: c.points.map((p, i) => `${i ? 'L' : 'M'}${X(i)},${Y(p.p)}`).join('') }, 'hist-path'));
  c.points.forEach((p, i) => svg.append(svgEl(doc, 'circle', { cx: X(i), cy: Y(p.p), r: p.cls === 'out' ? 5 : 4 }, `hist-dot ${p.cls}`)));
  return svg;
}

// 매매 분석 카드 — 막대는 SVG 칸(너비 = 값 ÷ 가장 큰 값)
function analysisBox(doc, el, A) {
  const T = HISTORY_TEXT;
  const sec = el('section', 'hist-analysis');
  sec.append(el('h3', 'hist-h', T.analysisHead));
  const grid = el('div', 'hist-cards');
  const card = (title) => {
    const c = el('div', 'hist-card');
    c.append(el('span', 'hist-card-t', title));
    grid.append(c);
    return c;
  };
  const bars = (rows) => {
    const max = Math.max(...rows.map((x) => x.v), 0) || 1;
    const b = el('div', 'hist-bars');
    for (const x of rows) {
      const row = el('div', 'hist-bar');
      const svg = svgEl(doc, 'svg', { viewBox: '0 0 100 8', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, 'hist-track');
      svg.append(svgEl(doc, 'rect', { x: 0, y: 0, width: 100, height: 8 }, 'hist-track-bg'));
      svg.append(svgEl(doc, 'rect', { x: 0, y: 0, width: Math.max(2, r1((x.v / max) * 100)), height: 8 }, `hist-track-fill${x.tone ? ` ${x.tone}` : ''}`));
      row.append(el('span', 'hist-bar-lbl', x.label), svg, el('span', `hist-bar-val${x.tone ? ` ${x.tone}` : ''}`, x.text));
      b.append(row);
    }
    return b;
  };
  if (A.stages) card(T.stagesCard).append(bars(A.stages), el('span', 'hist-sub', T.stagesSub));
  if (A.sides) card(T.sidesCard).append(bars(A.sides));
  if (A.wx) card(T.wxCard).append(bars(A.wx));
  if (A.ladder) {
    const c = card(T.ladderCard);
    c.append(el('span', 'hist-big', A.ladder.cells), el('span', 'hist-sub', T.ladderCellsSub));
    if (A.ladder.gain) c.append(el('span', `hist-big ${A.ladder.gainTone || ''}`.trim(), A.ladder.gain), el('span', 'hist-sub', T.ladderGainSub));
  }
  sec.append(grid);
  return sec;
}

// 제목 옆 PRO 배지(2026-11-30 요청) —view.pro === true(프로 모드 켜진 회원 — app.js proSkinNow)일 때만 보임
function setPro(badge, view) {
  if (badge) badge.hidden = !(view && view.pro === true);
}

// view = follow-view tradeHistoryView(trades, now) + { pro }
export function createTradeHistory({ doc = document } = {}) {
  let win = null;
  let body = null;
  let back = null;
  let badge = null;
  const ui = { openIds: new Set() }; // 펼친 끝난 매매 줄(매매 id) — 다시 그려도 유지, 새로 열면 비움
  const onKey = (e) => {
    if (!e || e.key !== 'Escape') return;
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    close();
  };
  function close() {
    if (!win) return;
    win.remove();
    win = null;
    body = null;
    badge = null;
    if (doc.removeEventListener) doc.removeEventListener('keydown', onKey);
    const root = rootOf(doc);
    if (root) root.classList.remove(HISTORY_OPEN_CLASS);
    const prev = back;
    back = null;
    if (prev && prev !== doc.body && prev.isConnected === true && typeof prev.focus === 'function') prev.focus();
  }
  function open(view) {
    if (!doc || !doc.body) return false;
    if (win) { update(view); return false; }
    back = doc.activeElement || null;
    const m = doc.createElement('div');
    m.className = 'ui-modal trade-history';
    m.id = 'trade-history';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-label', HISTORY_TEXT.title);
    const box = doc.createElement('div');
    box.className = 'ui-modal-box';
    const h = doc.createElement('h2');
    h.className = 'ui-modal-title';
    h.textContent = HISTORY_TEXT.title;
    badge = doc.createElement('span');
    badge.className = 'hist-pro';
    badge.textContent = HISTORY_TEXT.pro;
    h.append(badge);
    setPro(badge, view);
    body = doc.createElement('div');
    body.className = 'hist-body';
    const ok = doc.createElement('button');
    ok.type = 'button';
    ok.className = 'big-btn ui-close';
    ok.textContent = HISTORY_TEXT.close;
    ok.addEventListener('click', () => close());
    box.append(h, body, ok);
    m.append(box);
    m.addEventListener('click', (e) => { if (e && e.target === m) close(); });
    win = m;
    ui.openIds.clear(); // 새로 열면 모두 접힘
    fill(doc, body, view, ui);
    doc.body.append(m);
    if (doc.addEventListener) doc.addEventListener('keydown', onKey);
    const root = rootOf(doc);
    if (root) root.classList.add(HISTORY_OPEN_CLASS);
    if (typeof ok.focus === 'function') ok.focus({ preventScroll: true });
    return true;
  }
  function update(view) {
    if (win && body && view) {
      fill(doc, body, view, ui);
      setPro(badge, view);
    }
  }
  return { open, update, close, isOpen: () => !!win };
}
