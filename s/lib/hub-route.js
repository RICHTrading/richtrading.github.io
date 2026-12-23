// 앱 → 허브 길(2026-12-22 — 테일스케일 퍼널 입구 하나가 죽어 회원 앱이 끊긴 일): 허브 서버 직통 먼저, 안 되면 퍼널(CONFIG.hub).
// 앱의 다른 코드는 허브 주소를 지금처럼 CONFIG.hub로 쓴다. 여기서 fetch·EventSource를 감싸 그 주소만 지금 되는 길로 바꾼다.
// 처음 한 번 직통 /v1/health를 두드려 본다(답이 늦으면 기다리지 않고 퍼널로). 직통이 실패하면 1분 동안 퍼널, 그 뒤 뒤에서 다시 확인.
// 읽기(GET)만 다른 길로 한 번 더 보낸다. 보내기(POST 등 — 주문·명령)는 서버가 이미 받았을 수 있어 절대 다시 보내지 않는다.
export const ROUTE_COOL_MS = 60000;
export const ROUTE_FIRST_WAIT_MS = 1200;
export const ROUTE_PROBE_MS = 5000;

const trim = (s) => String(s || '').replace(/\/+$/, '');

export function createHubRoute({
  hub, direct = '', fetchImpl, now = () => Date.now(), timers = globalThis, signalFor = (ms) => AbortSignal.timeout(ms),
}) {
  const H = trim(hub);
  const D = trim(direct);
  let good = false; // 직통이 되는 것을 확인함
  let badAt = null; // 직통이 마지막으로 실패한 때
  let probing = null;
  const isHub = (u) => typeof u === 'string' && u.startsWith(`${H}/`) && !u.startsWith(`${H}/v1/ctl/`); // 동업자 컨트롤러는 퍼널로만(보안 규칙 28)
  const swap = (u, b) => `${b}${u.slice(H.length)}`;
  const base = () => (D && good ? D : H);

  function probe() {
    if (!probing) {
      probing = (async () => {
        try {
          const r = await fetchImpl(`${D}/v1/health`, { cache: 'no-store', mode: 'cors', credentials: 'omit', signal: signalFor(ROUTE_PROBE_MS) });
          good = !!r && r.ok === true;
        } catch {
          good = false;
        }
        badAt = good ? null : now();
        probing = null;
      })();
    }
    return probing;
  }

  async function pick() {
    if (good) return D;
    if (badAt !== null) {
      if (now() - badAt >= ROUTE_COOL_MS) probe();
      return H;
    }
    let timer;
    await Promise.race([probe(), new Promise((r) => { timer = timers.setTimeout(r, ROUTE_FIRST_WAIT_MS); })]);
    timers.clearTimeout(timer);
    return base();
  }

  async function routed(url, init = {}) {
    if (!D || !isHub(url)) return fetchImpl(url, init);
    const b = await pick();
    const sig = init.signal;
    try {
      return await fetchImpl(swap(url, b), init);
    } catch (e) {
      const closed = !!sig && sig.aborted;
      if (closed && !(sig.reason && sig.reason.name === 'TimeoutError')) throw e; // 앱이 스스로 닫음
      if (b !== D) {
        if (badAt !== null) badAt = -Infinity; // 퍼널도 안 됨 — 다음 요청 때 직통을 바로 다시 확인
        throw e;
      }
      good = false;
      badAt = now();
      const m = String(init.method || 'GET').toUpperCase();
      if (closed || (m !== 'GET' && m !== 'HEAD')) throw e;
      return fetchImpl(url, init);
    }
  }

  // 직통 실시간 연결이 끊김 — 1분 동안 퍼널로
  const lost = () => { good = false; badAt = now(); };

  return { fetch: routed, base, lost, isDirect: (u) => !!D && u.startsWith(`${D}/`), url: (u) => (isHub(u) ? swap(u, base()) : u) };
}

export function installHubRoute({ win = globalThis, hub, direct }) {
  if (!trim(direct)) return null;
  const orig = win.fetch;
  const route = createHubRoute({ hub, direct, fetchImpl: (u, i) => orig.call(win, u, i) });
  win.fetch = (u, i) => route.fetch(u, i);
  const ES = win.EventSource;
  // 브라우저는 끊긴 EventSource를 같은 주소로만 계속 다시 붙인다 — 직통이면 닫아서 앱이 새로 열게(그때는 퍼널) 함
  if (ES) {
    win.EventSource = class extends ES {
      constructor(u, o) {
        const to = route.url(u);
        super(to, o);
        if (route.isDirect(to)) this.addEventListener('error', () => { route.lost(); this.close(); });
      }
    };
  }
  return route;
}
