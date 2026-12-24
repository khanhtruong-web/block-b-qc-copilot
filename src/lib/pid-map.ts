/**
 * Lập bản đồ một tờ P&ID: đường ống nào mang số line nào, trên đó có van, vent, drain, thiết bị gì.
 * Chữ lấy từ lớp chữ, đường ống lần theo nét vẽ (pid-trace). Không có nét vẽ thì chỉ có danh sách tag, không biết line.
 */
import { Box, Tok, tokBox } from '@/lib/iso-parser';
import type { PidLine } from '@/lib/pid-trace';
import { VALVE_CODE_RE } from '@/lib/piping-class';

export type PidKind = 'VALVE' | 'DEVICE' | 'REDUCER' | 'EQUIP' | 'TIEIN' | 'OPEN' | 'CAP' | 'NOZZLE' | 'SLOPE';

export interface PidItem {
  kind: PidKind;
  /** VB-80044, RO-8011, SPYS-8009, SHR-8107; reducer ghi cỡ 4x2; slope ghi 1:100; OPEN là vent, drain không có tag; CAP là đầu ống có blind flange; NOZZLE là spray nozzle ở đầu ống */
  tag: string;
  /** mã loại van VB-105 */
  code?: string;
  size?: string;
  state?: string;
  /** chữ V hoặc D ở đầu nhánh */
  role?: 'V' | 'D';
  /** số line đầy đủ ghi trên P&ID, ví dụ 10"-FW-80082-A10 */
  line?: string;
  /** line phía bên kia khi thiết bị nằm đúng chỗ đổi số line */
  to?: string;
  /** hộp chữ */
  box: Box;
  /** ký hiệu trên đường ống */
  at?: [number, number];
  /** nằm trong phần tô màu của gói thử */
  scope?: boolean;
  /** van ở đầu nhánh: phía ngoài van có vạch flange bịt lại */
  shut?: boolean;
  /** đồng hồ nối thẳng vào ống, không phải tín hiệu treo cạnh line */
  mounted?: boolean;
}

export interface PidLabel {
  no: string;
  box: Box;
  scope?: boolean;
  /** có ghi chú "delete" chỉ vào */
  gone?: boolean;
}

export interface PidMap {
  /** tăng khi cách đọc thay đổi, để máy đang giữ bản cũ tự đọc lại */
  v: number;
  page: number;
  labels: PidLabel[];
  items: PidItem[];
  /** cặp line nối trực tiếp với nhau trên hình */
  links: [string, string][];
  /** đầu ống cụt mà không nhận ra ký hiệu bịt: có thể là cap hàn, nút ren, hay đầu nối thiết bị; stub là nhánh ngắn rẽ từ ống chính */
  ends?: { line: string; at: [number, number]; stub?: boolean }[];
  /** ghi chú tay trên bản vẽ có nhắc số line: connect to line 4"-FW-80213-A12 */
  notes: { text: string; box: Box }[];
  /** tờ này có tô màu phạm vi gói thử */
  marked: boolean;
  /** đã lần theo nét vẽ; false là chỉ đọc chữ */
  traced: boolean;
  /** có PDF, đã thử lần nét mà không được: đừng thử lại mỗi lần mở app */
  tried?: boolean;
}

export const PID_MAP_V = 2;
/** Nhánh vent, drain trên P&ID ngắn hơn mức này */
const STUB = 90;
/** Tờ P&ID thường có vài trăm đoạn ống; quá mức này là nét hoa văn, không phải ống, lần theo chỉ làm đứng máy */
const MAX_PIPES = 8000;

const LINE_TEXT = /^(?:\d+[.-]\d+\/\d+|\d+\/\d+|\d+)"-[A-Z]{1,4}-\d{4,5}-[A-Z][A-Z0-9]*(?:-[A-Z]{1,3})?$/;
const VALVE_TAG = /^(?:V[A-Z]{1,2}|SDV|ESDV|BDV|XV|FCV|PCV|LCV|TCV|MOV|HCV)-\d{4,5}[A-Z]?$/;
const STATE = /^(CSO|CSC|LO|LC|NC|NO|ILO|ILC)$/;
const SIZE = /^(\d+(?:\s*\d+\/\d+)?|\d+\/\d+)"$/;
const REDUCER = /^(\d+(?:\s*\d+\/\d+)?|\d+\/\d+)"\s*[xX]\s*(\d+(?:\s*\d+\/\d+)?|\d+\/\d+)"?$/;
/** Chữ ở nửa trên vòng tròn hoặc ô vuông; số ở nửa dưới */
const TOP = /^(?!TP$|HU$|NOTE$|NC$|NO$|LO$|LC$|FO$|FC$|CSO$|CSC$|TSO$)[A-Z]{2,5}$/;
const EQUIP = /^(?:SHR|SMO|PK|P|V|E|F|T|D|DTH|DHH|DHN|DTN)-\d{4,5}[A-Z]?(?:\/N\d+)?$/;

/** FW-80082: phần không đổi của số line dù cỡ ống hay class thay đổi dọc tuyến */
export const lineKeyOf = (no: string): string => no.replace(/\s/g, '').match(/"-([A-Z]{1,4}-\d{4,5})/)?.[1] ?? '';

/** Số line gọn: bỏ khoảng trắng */
const tidy = (s: string) => s.replace(/\s+/g, '').replace(/[“”]/g, '"');

const cx = (b: Box) => (b[0] + b[2]) / 2;
const cy = (b: Box) => (b[1] + b[3]) / 2;
const boxDist = (x: number, y: number, b: Box) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));
const join = (bs: Box[]): Box => [Math.min(...bs.map((b) => b[0])), Math.min(...bs.map((b) => b[1])), Math.max(...bs.map((b) => b[2])), Math.max(...bs.map((b) => b[3]))];
const hyp = Math.hypot;

/* ------------------------------------------------------------------ */
/* Chữ                                                                  */
/* ------------------------------------------------------------------ */

interface Word {
  t: Tok;
  s: string;
  box: Box;
  x: number;
  y: number;
}

/** Van: tag, mã loại, cỡ, trạng thái in sát nhau, cùng chiều chữ */
function readValves(words: Word[]): PidItem[] {
  const out: PidItem[] = [];
  const near = (v: Word, re: RegExp, max: number, not?: RegExp) =>
    words
      .filter((w) => w !== v && Math.abs(w.t.a - v.t.a) < 6 && re.test(w.s) && !(not && not.test(w.s)))
      .map((w) => ({ w, d: hyp(w.x - v.x, w.y - v.y) }))
      .filter((o) => o.d < max)
      .sort((a, b) => a.d - b.d);
  const valves = words.filter((w) => VALVE_TAG.test(w.s));
  const taken = new Set<Word>();
  // Mỗi mã loại, cỡ, trạng thái chỉ thuộc một van: ghép cặp gần nhất trước
  const pair = (re: RegExp, max: number, same: (v: Word, w: Word) => boolean, not?: RegExp) => {
    const got = new Map<Word, Word>();
    const all = valves.flatMap((v) => near(v, re, max, not).filter((o) => same(v, o.w)).map((o) => ({ v, ...o }))).sort((a, b) => a.d - b.d);
    for (const o of all) {
      if (got.has(o.v) || taken.has(o.w)) continue;
      got.set(o.v, o.w);
      taken.add(o.w);
    }
    return got;
  };
  const codes = pair(VALVE_CODE_RE, 40, (v, w) => w.s.split('-')[0] === v.s.split('-')[0], VALVE_TAG);
  const states = pair(STATE, 34, () => true);
  const sizes = pair(SIZE, 62, () => true);
  for (const v of valves) {
    const parts = [v, codes.get(v), states.get(v)].filter((w): w is Word => Boolean(w));
    out.push({
      kind: 'VALVE',
      tag: v.s,
      code: codes.get(v)?.s,
      state: states.get(v)?.s,
      size: sizes.get(v)?.s.replace('"', ''),
      box: join(parts.map((w) => w.box)),
    });
  }
  return out;
}

/** Thiết bị hai dòng trong vòng tròn, ô vuông hoặc lục giác: RO trên, 8011 dưới */
function readBubbles(words: Word[]): PidItem[] {
  const out: PidItem[] = [];
  const nums = words.filter((w) => /^\d{4,5}[A-Z]?$/.test(w.s) && Math.abs(w.t.a) < 4);
  const used = new Set<Word>();
  const tops = words.filter((w) => Math.abs(w.t.a) < 4 && (TOP.test(w.s) || w.s === 'TP'));
  const pairs = nums
    .flatMap((n) => tops.map((t) => ({ n, t, dx: Math.abs(t.x - n.x), dy: n.y - t.y })))
    // Ô vuông ghi chữ lệch trái trên, số lệch phải dưới
    .filter((o) => o.dy > 4 && o.dy < 28 && o.dx < 22)
    .sort((a, b) => a.dx + a.dy - b.dx - b.dy);
  for (const { n, t } of pairs) {
    if (used.has(n) || used.has(t)) continue;
    used.add(n);
    used.add(t);
    out.push({ kind: t.s === 'TP' ? 'TIEIN' : 'DEVICE', tag: `${t.s}-${n.s}`, box: join([t.box, n.box]) });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Đường ống                                                            */
/* ------------------------------------------------------------------ */

interface Edge {
  a: number;
  b: number;
  len: number;
  /** khoảng hở giữa hai đầu ống thẳng hàng: van, côn, mặt bích, chỗ vẽ ngắt nét */
  gap: boolean;
  no?: string;
  cost: number;
  /** chỗ đổi cỡ hoặc đổi class: số line thường đổi tại đây */
  step?: number;
  scope?: boolean;
}

interface Net {
  x: number[];
  y: number[];
  edges: Edge[];
  at: number[][];
}

const black = (c: string) => /^#(?:0|1|2|3)[0-9a-f](?:0|1|2|3)[0-9a-f](?:0|1|2|3)[0-9a-f]$/.test(c);
const JOIN = 1.7;

function buildNet(pipes: PidLine[]): Net {
  const net: Net = { x: [], y: [], edges: [], at: [] };
  const grid = new Map<string, number[]>();
  const node = (x: number, y: number): number => {
    const gx = Math.round(x / 4);
    const gy = Math.round(y / 4);
    for (let i = gx - 1; i <= gx + 1; i++)
      for (let j = gy - 1; j <= gy + 1; j++) for (const n of grid.get(`${i},${j}`) ?? []) if (hyp(net.x[n] - x, net.y[n] - y) < JOIN) return n;
    const n = net.x.push(x) - 1;
    net.y.push(y);
    net.at.push([]);
    const k = `${gx},${gy}`;
    grid.set(k, [...(grid.get(k) ?? []), n]);
    return n;
  };
  const raw: [number, number][] = [];
  /** đầu ống cụt → hướng đi ra; nhiều ống gặp nhau thì null */
  const free = new Map<number, [number, number] | null>();
  const seen = new Set<string>();
  for (const p of pipes) {
    const a = node(p.x0, p.y0);
    const b = node(p.x1, p.y1);
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (a === b || seen.has(k)) continue;
    seen.add(k);
    raw.push([a, b]);
    const len = hyp(net.x[b] - net.x[a], net.y[b] - net.y[a]);
    const u: [number, number] = [(net.x[b] - net.x[a]) / len, (net.y[b] - net.y[a]) / len];
    free.set(b, free.has(b) ? null : u);
    free.set(a, free.has(a) ? null : [-u[0], -u[1]]);
  }
  // Đầu một đoạn chạm vào giữa đoạn khác là chỗ rẽ nhánh: cắt đoạn đó ra
  for (const [a, b] of raw) {
    const [x0, y0, x1, y1] = [net.x[a], net.y[a], net.x[b], net.y[b]];
    const len = hyp(x1 - x0, y1 - y0);
    const ux = (x1 - x0) / len;
    const uy = (y1 - y0) / len;
    const cuts: { n: number; s: number }[] = [];
    for (let n = 0; n < net.x.length; n++) {
      if (n === a || n === b) continue;
      const s = (net.x[n] - x0) * ux + (net.y[n] - y0) * uy;
      if (s < 1 || s > len - 1) continue;
      const off = -(net.x[n] - x0) * uy + (net.y[n] - y0) * ux;
      // Đầu nhánh có khi dừng trước ống cái vài point: vẫn là nối nếu nhánh đang đi thẳng vào ống
      const out = free.get(n);
      const into = out ? Math.sign(off) * (out[0] * uy - out[1] * ux) : 0;
      if (Math.abs(off) < JOIN || (into > 0.9 && Math.abs(off) < 4.5)) cuts.push({ n, s });
    }
    cuts.sort((p, q) => p.s - q.s);
    let from = a;
    for (const to of [...cuts.map((c) => c.n), b]) {
      if (to !== from) addEdge(net, from, to, false);
      from = to;
    }
  }
  return net;
}

function addEdge(net: Net, a: number, b: number, gap: boolean): void {
  if (net.at[a].some((e) => net.edges[e].a === b || net.edges[e].b === b)) return;
  const e = net.edges.push({ a, b, len: hyp(net.x[a] - net.x[b], net.y[a] - net.y[b]), gap, cost: Infinity }) - 1;
  net.at[a].push(e);
  net.at[b].push(e);
}

const other = (e: Edge, n: number) => (e.a === n ? e.b : e.a);

/** Hướng đi ra khỏi một đầu ống cụt */
function outward(net: Net, n: number): [number, number] {
  const e = net.edges[net.at[n][0]];
  const o = other(e, n);
  return [(net.x[n] - net.x[o]) / e.len, (net.y[n] - net.y[o]) / e.len];
}

/** Từ một đầu cụt đi ngược về chỗ rẽ nhánh: bao xa. Đi hết ống mà không gặp chỗ rẽ thì là đầu ống chính */
function stubLength(net: Net, n: number): number {
  let len = 0;
  let from = net.at[n][0];
  let at = other(net.edges[from], n);
  for (let k = 0; k < 12; k++) {
    len += net.edges[from].len;
    const es = net.at[at];
    if (es.length > 2) return len;
    const next = es.find((e) => e !== from);
    if (next === undefined) break;
    from = next;
    at = other(net.edges[next], at);
  }
  return Infinity;
}

/** Nối hai đầu ống cụt thẳng hàng, quay mặt vào nhau */
function bridge(net: Net): void {
  const ends = net.x.map((_, i) => i).filter((i) => net.at[i].length === 1);
  const pairs: { a: number; b: number; d: number }[] = [];
  for (let i = 0; i < ends.length; i++)
    for (let j = i + 1; j < ends.length; j++) {
      const [a, b] = [ends[i], ends[j]];
      const dx = net.x[b] - net.x[a];
      const dy = net.y[b] - net.y[a];
      const d = hyp(dx, dy);
      if (d > 52 || d < 0.1) continue;
      const [ax, ay] = outward(net, a);
      const [bx, by] = outward(net, b);
      if ((dx * ax + dy * ay) / d < 0.985 || (-dx * bx - dy * by) / d < 0.985) continue;
      if (Math.abs(-dx * ay + dy * ax) > 2) continue;
      pairs.push({ a, b, d });
    }
  pairs.sort((p, q) => p.d - q.d);
  const used = new Set<number>();
  for (const p of pairs) {
    if (used.has(p.a) || used.has(p.b)) continue;
    used.add(p.a);
    used.add(p.b);
    addEdge(net, p.a, p.b, true);
  }
}

const segDist = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
  return hyp(x - x0 - t * dx, y - y0 - t * dy);
};
const edgeDist = (net: Net, e: Edge, x: number, y: number) => segDist(x, y, net.x[e.a], net.y[e.a], net.x[e.b], net.y[e.b]);
/** Chân đường vuông góc hạ xuống đoạn ống */
const footOn = (net: Net, e: Edge, x: number, y: number): [number, number] => {
  const dx = net.x[e.b] - net.x[e.a];
  const dy = net.y[e.b] - net.y[e.a];
  const t = Math.max(0, Math.min(1, ((x - net.x[e.a]) * dx + (y - net.y[e.a]) * dy) / (dx * dx + dy * dy || 1)));
  return [net.x[e.a] + t * dx, net.y[e.a] + t * dy];
};

/** Nét nằm ngay dưới chữ, chạy cùng chiều chữ */
function underText(w: Word, lines: { x0: number; y0: number; x1: number; y1: number }[]): number {
  const r = (w.t.a * Math.PI) / 180;
  const ux = Math.cos(r);
  const uy = -Math.sin(r);
  const vx = -uy;
  const vy = ux;
  let best = -1;
  let score = Infinity;
  lines.forEach((l, i) => {
    const s0 = (l.x0 - w.t.x) * ux + (l.y0 - w.t.y) * uy;
    const s1 = (l.x1 - w.t.x) * ux + (l.y1 - w.t.y) * uy;
    const o0 = (l.x0 - w.t.x) * vx + (l.y0 - w.t.y) * vy;
    const o1 = (l.x1 - w.t.x) * vx + (l.y1 - w.t.y) * vy;
    if (Math.abs(o0 - o1) > 1.5 || o0 < -1 || o0 > 13) return;
    const over = Math.min(Math.max(s0, s1), w.t.w) - Math.max(Math.min(s0, s1), 0);
    if (over < Math.min(12, w.t.w * 0.25)) return;
    const q = Math.abs(o0 - 4.5) - Math.min(over / w.t.w, 1) * 2;
    if (q < score) [score, best] = [q, i];
  });
  return best;
}

/** Nhãn line đặt xa ống, có đường dẫn: lần theo nét mảnh từ gạch chân tới đầu chỉ vào ống */
function followLeader(w: Word, thin: PidLine[]): [number, number] | null {
  const i = underText(w, thin);
  if (i < 0) return null;
  const start = thin[i];
  if (hyp(start.x1 - start.x0, start.y1 - start.y0) > w.t.w * 1.9 + 20) return null;
  const used = new Set<PidLine>([start]);
  for (const first of [
    [start.x0, start.y0],
    [start.x1, start.y1],
  ] as [number, number][]) {
    let at = first;
    let moved = 0;
    for (let k = 0; k < 4; k++) {
      const nx = thin.find((l) => !used.has(l) && hyp(l.x1 - l.x0, l.y1 - l.y0) > 4 && (hyp(l.x0 - at[0], l.y0 - at[1]) < 1.3 || hyp(l.x1 - at[0], l.y1 - at[1]) < 1.3));
      if (!nx) break;
      used.add(nx);
      const to: [number, number] = hyp(nx.x0 - at[0], nx.y0 - at[1]) < 1.3 ? [nx.x1, nx.y1] : [nx.x0, nx.y0];
      moved += hyp(to[0] - at[0], to[1] - at[1]);
      at = to;
    }
    if (moved > 5) return at;
  }
  return null;
}

/**
 * Đường dẫn từ khung tag của thiết bị (ô vuông, vòng tròn) tới ký hiệu trên ống. Đường dẫn bắt đầu ở mép khung,
 * chạy theo hướng ra xa tâm khung; mọi nét của khung thì không ra khỏi khung.
 */
function tagLeader(box: Box, lines: PidLine[]): [number, number] | null {
  const x = cx(box);
  const y = cy(box);
  let best: { to: [number, number]; q: number; l: PidLine } | null = null;
  for (const l of lines) {
    const len = hyp(l.x1 - l.x0, l.y1 - l.y0);
    if (len < 7 || len > 190) continue;
    for (const [px, py, qx, qy] of [
      [l.x0, l.y0, l.x1, l.y1],
      [l.x1, l.y1, l.x0, l.y0],
    ]) {
      const r = hyp(px - x, py - y);
      if (r < 13 || r > 26 || hyp(qx - x, qy - y) < r + 5) continue;
      const cos = ((qx - px) * (px - x) + (qy - py) * (py - y)) / (len * r);
      if (cos < 0.8) continue;
      // Khung tròn bán kính 20, khung vuông có góc cách tâm 21: đường dẫn bắt đầu quanh đó
      const q = (1 - cos) * 30 + Math.max(0, r - 21.5) + Math.max(0, 15 - r);
      if (!best || q < best.q) best = { to: [qx, qy], q, l };
    }
  }
  if (!best) return null;
  let at = best.to;
  const used = new Set<PidLine>([best.l]);
  for (let k = 0; k < 3; k++) {
    const nx = lines.find((l) => !used.has(l) && hyp(l.x1 - l.x0, l.y1 - l.y0) > 9 && Math.abs(l.lw - best!.l.lw) < 0.1 && (hyp(l.x0 - at[0], l.y0 - at[1]) < 0.6 || hyp(l.x1 - at[0], l.y1 - at[1]) < 0.6));
    if (!nx) break;
    used.add(nx);
    at = hyp(nx.x0 - at[0], nx.y0 - at[1]) < 0.6 ? [nx.x1, nx.y1] : [nx.x0, nx.y0];
  }
  return at;
}

/** Ký hiệu vẽ bằng khung chữ nhật (van an toàn, van xả khí) mà đường dẫn chỉ vào */
function symbolBox(p: [number, number], lines: PidLine[]): Box | null {
  for (let i = 0; i + 3 < lines.length; i++) {
    const q = lines.slice(i, i + 4);
    if (!q.every((l, k) => hyp(l.x1 - q[(k + 1) % 4].x0, l.y1 - q[(k + 1) % 4].y0) < 0.3)) continue;
    const xs = q.map((l) => l.x0);
    const ys = q.map((l) => l.y0);
    const b: Box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (b[2] - b[0] < 8 || b[3] - b[1] < 8 || b[2] - b[0] > 46 || b[3] - b[1] > 46) continue;
    if (boxDist(p[0], p[1], b) < 1.6) return b;
  }
  return null;
}

/** Loang số line từ chỗ ghi nhãn ra dọc ống. Rẽ nhánh và đi qua mặt bích tie-in đều tốn, nên nhánh có nhãn riêng không bị ống cái chiếm */
function flood(net: Net, seeds: { e: number; no: string }[]): void {
  interface Step {
    e: number;
    n: number;
    cost: number;
    no: string;
  }
  const heap: Step[] = [];
  const push = (s: Step) => {
    let i = heap.push(s) - 1;
    while (i && heap[(i - 1) >> 1].cost > heap[i].cost) {
      const p = (i - 1) >> 1;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = (): Step => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= heap.length) break;
        const c = l + 1 < heap.length && heap[l + 1].cost < heap[l].cost ? l + 1 : l;
        if (heap[i].cost <= heap[c].cost) break;
        [heap[i], heap[c]] = [heap[c], heap[i]];
        i = c;
      }
    }
    return top;
  };
  for (const { e, no } of seeds) {
    const edge = net.edges[e];
    if (edge.cost === 0) continue;
    edge.cost = 0;
    edge.no = no;
    push({ e, n: edge.a, cost: 0, no });
    push({ e, n: edge.b, cost: 0, no });
  }
  while (heap.length) {
    const s = pop();
    const from = net.edges[s.e];
    if (s.cost > from.cost + 1e-9 && from.no !== s.no) continue;
    const back = other(from, s.n);
    const ux = (net.x[s.n] - net.x[back]) / from.len;
    const uy = (net.y[s.n] - net.y[back]) / from.len;
    for (const f of net.at[s.n]) {
      if (f === s.e) continue;
      const to = net.edges[f];
      const far = other(to, s.n);
      const straight = ((net.x[far] - net.x[s.n]) * ux + (net.y[far] - net.y[s.n]) * uy) / to.len;
      if (straight < -0.5) continue;
      const turn = net.at[s.n].length > 2 && straight < 0.9 ? 1 : 0;
      // Cặp mặt bích hở vài point là chỗ tie-in, số line thường đổi ở đó
      const joint = to.gap && to.len < 8 ? 0.3 : 0;
      const cost = s.cost + turn + Math.max(joint, to.step ?? 0) + to.len / 20000;
      if (cost >= to.cost - 1e-9) continue;
      to.cost = cost;
      to.no = s.no;
      push({ e: f, n: far, cost, no: s.no });
    }
  }
}

/** Đánh dấu chỗ đổi cỡ (chữ côn 8"x6") và chỗ đổi class (chữ A10 | A12 hai bên một vạch) để số line dừng đúng chỗ */
function stepsAt(net: Net, words: Word[], items: PidItem[]): void {
  const gaps = net.edges.filter((e) => e.gap);
  const mid = (e: Edge): [number, number] => [(net.x[e.a] + net.x[e.b]) / 2, (net.y[e.a] + net.y[e.b]) / 2];
  for (const it of items) {
    if (it.kind !== 'REDUCER') continue;
    const e = gaps.map((k) => ({ k, d: hyp(mid(k)[0] - cx(it.box), mid(k)[1] - cy(it.box)) })).filter((o) => o.k.len > 8 && o.k.len < 34).sort((p, q) => p.d - q.d)[0];
    if (e && e.d < 34) e.k.step = 0.6;
  }
  const cls = words.filter((w) => Math.abs(w.t.a) < 4 && /^[A-Z]{1,2}\d{1,2}[A-Z]{0,2}$/.test(w.s));
  for (const p of cls)
    for (const q of cls) {
      if (p === q || p.s === q.s || q.x <= p.x || q.x - p.x > 75 || Math.abs(p.y - q.y) > 2) continue;
      const x = (p.x + q.x) / 2;
      // Vạch đổi class đứng ngay mép van hoặc mặt bích: tính cho khoảng hở gần vạch nhất, không có thì cho đoạn ống nó cắt qua
      const near = net.edges
        .map((k) => ({ k, d: segDist(x, p.y, net.x[k.a], net.y[k.a], net.x[k.b], net.y[k.b]) + (k.gap ? 0 : 8), side: Math.max(Math.min(net.x[k.a], net.x[k.b]) - x, x - Math.max(net.x[k.a], net.x[k.b]), 0) }))
        .filter((o) => o.d < 62 && o.side < 6)
        .sort((a, b) => a.d - b.d)[0];
      if (near) near.k.step = 2;
    }
}

/** Màu tô phạm vi gói thử: nét dày có màu chạy đè lên ống nhiều nhất */
function scopeLines(net: Net, lines: PidLine[]): PidLine[] {
  const groups = new Map<string, PidLine[]>();
  for (const l of lines) {
    if (l.solid || l.lw < 3 || black(l.c)) continue;
    const k = `${l.c} ${l.lw.toFixed(0)}`;
    groups.set(k, [...(groups.get(k) ?? []), l]);
  }
  let best: { on: number; list: PidLine[] } | null = null;
  for (const list of groups.values()) {
    let on = 0;
    let all = 0;
    for (const l of list) {
      const len = hyp(l.x1 - l.x0, l.y1 - l.y0);
      all += len;
      let hit = 0;
      for (const k of [0.15, 0.35, 0.5, 0.65, 0.85]) {
        const x = l.x0 + (l.x1 - l.x0) * k;
        const y = l.y0 + (l.y1 - l.y0) * k;
        if (net.edges.some((e) => edgeDist(net, e, x, y) < 3.2)) hit++;
      }
      on += (len * hit) / 5;
    }
    if (on > all * 0.45 && on > 60 && on > (best?.on ?? 0)) best = { on, list };
  }
  return best?.list ?? [];
}

/* ------------------------------------------------------------------ */
/* Gộp                                                                  */
/* ------------------------------------------------------------------ */

interface Anchor {
  x: number;
  y: number;
  /** các đoạn ống hai bên */
  edges: number[];
  /** khoảng hở; đầu cụt là 0 */
  gap: number;
  /** hướng ra của đầu cụt */
  out?: [number, number];
  /** nút của đầu cụt */
  node?: number;
}

export interface PidPage {
  page: number;
  w: number;
  h: number;
  toks: Tok[];
  lines?: PidLine[];
}

/** Đọc cho chắc: tờ nào vẽ kiểu lạ làm hỏng bước lần ống thì vẫn lấy phần chữ, một tờ khó không chặn cả gói */
export function readPidMap(input: PidPage): PidMap {
  const tried = input.lines ? { tried: true } : {};
  for (const lines of input.lines?.length ? [input.lines, undefined] : [undefined])
    try {
      const map = buildPidMap({ ...input, lines });
      return map.traced ? map : { ...map, ...tried };
    } catch (e) {
      console.warn(`Không đọc được P&ID trang ${input.page}${lines ? ', thử lại chỉ với phần chữ' : ''}`, e);
    }
  return { v: PID_MAP_V, page: input.page, labels: [], items: [], links: [], notes: [], marked: false, traced: false, ...tried };
}

export function buildPidMap(input: PidPage): PidMap {
  const { page, w: W, h: H, toks, lines = [] } = input;
  const words: Word[] = toks
    .filter((t) => t.h < 40 && t.w > 0.5)
    // Bỏ khung tên và cột ghi chú dưới đáy
    .filter((t) => t.y < H * 0.845 && t.y > H * 0.045)
    .map((t) => {
      const box = tokBox(t);
      return { t, s: t.s.trim(), box, x: cx(box), y: cy(box) };
    });

  const deleted = words.filter((w) => /^delete/i.test(w.s));
  const marks = words
    .map((w) => ({ w, no: tidy(w.s) }))
    // Số bản vẽ nối tiếp, ghi chú "connect to line …" không phải nhãn trên ống
    .filter((o) => LINE_TEXT.test(o.no));
  const gone = new Set<Word>();
  for (const d of deleted) {
    const near = marks.map((o) => ({ o, d: boxDist(d.x, d.y, o.w.box) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 70) gone.add(near.o.w);
  }

  const items: PidItem[] = [...readValves(words), ...readBubbles(words)];
  for (const w of words) {
    const s = tidy(w.s);
    if (EQUIP.test(s)) items.push({ kind: 'EQUIP', tag: s, box: w.box });
    const r = w.s.match(REDUCER);
    if (r) items.push({ kind: 'REDUCER', tag: `${r[1].replace(/\s+/g, ' ')}x${r[2].replace(/\s+/g, ' ')}`, box: w.box });
  }
  const notes = words.filter((w) => /[a-z]{3}/.test(w.s) && /"-[A-Z]{1,4}-\d{4,5}/.test(w.s)).map((w) => ({ text: w.s, box: w.box }));
  const labels: PidLabel[] = marks.map(({ w, no }) => ({ no, box: w.box, ...(gone.has(w) ? { gone: true } : {}) }));

  if (!lines.length) return { v: PID_MAP_V, page, labels, items: items.map(round), links: [], notes, marked: false, traced: false };

  /* Kiểu nét của ống: kiểu nằm dưới nhiều nhãn line nhất */
  const inside = (l: PidLine) => Math.max(l.y0, l.y1) < H * 0.845 && Math.min(l.x0, l.x1) > W * 0.03 && Math.max(l.x0, l.x1) < W * 0.975 && Math.min(l.y0, l.y1) > H * 0.045;
  const ink = lines.filter((l) => black(l.c) && inside(l));
  const style = (l: PidLine) => (l.solid ? 'S' : `L${l.lw.toFixed(1)}`);
  const votes = new Map<string, number>();
  const longInk = ink.filter((l) => hyp(l.x1 - l.x0, l.y1 - l.y0) > 14);
  for (const { w } of marks) {
    const i = underText(w, longInk);
    if (i >= 0) votes.set(style(longInk[i]), (votes.get(style(longInk[i])) ?? 0) + 1);
  }
  const top = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'S';
  const thickest = 1.75;
  const pipes = ink.filter((l) => style(l) === top && (!l.solid || (l.lw > 0.45 && l.lw < thickest)) && hyp(l.x1 - l.x0, l.y1 - l.y0) > 3);
  const thin = ink.filter((l) => !l.solid && style(l) !== top);
  if (pipes.length > MAX_PIPES) throw new Error(`${pipes.length} đoạn nét`);

  const net = buildNet(pipes);
  bridge(net);

  const pipeEdges = net.edges.map((e) => ({ x0: net.x[e.a], y0: net.y[e.a], x1: net.x[e.b], y1: net.y[e.b] }));
  const seeds: { e: number; no: string }[] = [];
  for (const { w, no } of marks) {
    if (gone.has(w)) continue;
    let e = underText(w, pipeEdges);
    if (e < 0 || net.edges[e].len < 6) {
      const tip = followLeader(w, thin);
      const from = tip ?? [w.x, w.y];
      const near = net.edges.map((x, i) => ({ i, d: edgeDist(net, x, from[0], from[1]) })).sort((a, b) => a.d - b.d)[0];
      e = near && near.d < (tip ? 9 : 26) ? near.i : -1;
    }
    if (e >= 0) seeds.push({ e, no });
  }
  stepsAt(net, words, items);
  flood(net, seeds);

  const scope = scopeLines(net, lines);
  const inScope = (x: number, y: number, r: number) => scope.some((l) => segDist(x, y, l.x0, l.y0, l.x1, l.y1) < r);
  if (scope.length)
    for (const e of net.edges) {
      let hit = 0;
      for (const k of [0.1, 0.3, 0.5, 0.7, 0.9]) if (inScope(net.x[e.a] + (net.x[e.b] - net.x[e.a]) * k, net.y[e.a] + (net.y[e.b] - net.y[e.a]) * k, 4)) hit++;
      e.scope = hit >= 3;
    }

  /* Chỗ đặt được thiết bị: khoảng hở giữa hai đầu ống và đầu ống cụt */
  const anchors: Anchor[] = [];
  net.edges.forEach((e, i) => {
    if (!e.gap) return;
    const sides = [e.a, e.b].flatMap((n) => net.at[n].filter((k) => k !== i));
    anchors.push({ x: (net.x[e.a] + net.x[e.b]) / 2, y: (net.y[e.a] + net.y[e.b]) / 2, edges: [i, ...sides], gap: e.len });
  });
  net.at.forEach((es, n) => {
    if (es.length !== 1 || net.edges[es[0]].gap) return;
    const out = outward(net, n);
    anchors.push({ x: net.x[n] + out[0] * 17, y: net.y[n] + out[1] * 17, edges: [es[0]], gap: 0, out, node: n });
  });
  const namesOf = (a: Anchor) => [...new Set(a.edges.map((i) => net.edges[i]).filter((e) => e.no).sort((p, q) => p.cost - q.cost).map((e) => e.no!))];
  const lineOf = (a: Anchor) => namesOf(a)[0];
  const put = (it: PidItem, a: Anchor) => {
    const [line, to] = namesOf(a);
    it.at = [a.x, a.y];
    it.line = line;
    if (to) it.to = to;
    it.scope = scopeOf(a);
  };
  /** Cờ giới hạn gói cắm ngay mép van, nên van chỉ thuộc gói khi nét tô chạy qua nó hoặc cả hai bên đều tô */
  const scopeOf = (a: Anchor) => {
    if (!scope.length) return undefined;
    const sides = a.edges.map((i) => net.edges[i]).filter((e) => !e.gap && e.len > 4);
    return a.gap ? inScope(a.x, a.y, 5) || (sides.length > 1 && sides.every((e) => e.scope)) : inScope(a.x, a.y, 7) || sides.some((e) => e.scope);
  };

  /* Van: mỗi chỗ hở chỉ có một van */
  const valves = items.filter((i) => i.kind === 'VALVE');
  const taken = new Set<Anchor>();
  const pairs = valves
    .flatMap((v) => anchors.filter((a) => a.gap === 0 || a.gap > 13).map((a) => ({ v, a, d: boxDist(a.x, a.y, v.box) + hyp(a.x - cx(v.box), a.y - cy(v.box)) * 0.12 + (lineOf(a) ? 0 : 24) })))
    .filter((o) => o.d < 52)
    .sort((p, q) => p.d - q.d);
  for (const { v, a } of pairs) {
    if (v.at || taken.has(a)) continue;
    taken.add(a);
    put(v, a);
  }

  /** Ống có số line gần nhất, cho van và thiết bị nằm trên nhánh xiên hoặc khung hãng vẽ rời */
  const named = net.edges.filter((e) => e.no);
  const nearLine = (x: number, y: number, reach: number) => {
    const e = named.map((k) => ({ k, d: edgeDist(net, k, x, y) })).sort((p, q) => p.d - q.d)[0];
    return e && e.d < reach ? e.k : undefined;
  };
  for (const v of valves) {
    if (v.line) continue;
    const e = nearLine(cx(v.box), cy(v.box), 60);
    v.line = e?.no;
    v.scope ??= scope.length ? inScope(v.at?.[0] ?? cx(v.box), v.at?.[1] ?? cy(v.box), 12) : undefined;
  }
  // Cỡ van in sát ký hiệu van, có khi ở phía đối diện tag: ghép theo khoảng cách tới ký hiệu
  const placed = valves.filter((v) => v.at);
  const sizes = placed.flatMap((v) => words.filter((k) => SIZE.test(k.s)).map((k) => ({ v, k, d: hyp(k.x - v.at![0], k.y - v.at![1]) }))).filter((o) => o.d < 40).sort((p, q) => p.d - q.d);
  const sized = new Set<PidItem>();
  const spent = new Set<Word>();
  for (const { v, k } of sizes) {
    if (sized.has(v) || spent.has(k)) continue;
    sized.add(v);
    spent.add(k);
    v.size = k.s.replace('"', '');
  }

  /* Chữ V, D ở đầu nhánh cụt */
  for (const w of words) {
    if (!/^[VD]$/.test(w.s)) continue;
    const hit = anchors
      .filter((a) => a.out)
      .map((a) => {
        const dx = w.x - a.x;
        const dy = w.y - a.y;
        return { a, along: dx * a.out![0] + dy * a.out![1], side: Math.abs(-dx * a.out![1] + dy * a.out![0]) };
      })
      .filter((o) => o.along > 4 && o.along < 62 && o.side < 9)
      .sort((p, q) => p.along - q.along)[0];
    const role = w.s as 'V' | 'D';
    const v = hit && valves.find((i) => i.at && i.at[0] === hit.a.x && i.at[1] === hit.a.y);
    if (v) {
      v.role = role;
      v.box = join([v.box, w.box]);
    } else if (hit) items.push({ kind: 'OPEN', tag: '', role, box: w.box, at: [hit.a.x, hit.a.y], line: lineOf(hit.a), scope: scopeOf(hit.a) });
  }

  /* Đầu ống cụt có vạch ngang chặn lại, không có van: bích mù */
  const ticks = thin.filter((l) => {
    const d = hyp(l.x1 - l.x0, l.y1 - l.y0);
    return d > 6 && d < 18;
  });
  for (const a of anchors) {
    if (!a.out || taken.has(a) || !lineOf(a)) continue;
    const [ox, oy] = a.out;
    const ex = a.x - ox * 17;
    const ey = a.y - oy * 17;
    const bars = ticks.filter((l) => {
      const along0 = (l.x0 - ex) * ox + (l.y0 - ey) * oy;
      const along1 = (l.x1 - ex) * ox + (l.y1 - ey) * oy;
      const side0 = -(l.x0 - ex) * oy + (l.y0 - ey) * ox;
      const side1 = -(l.x1 - ex) * oy + (l.y1 - ey) * ox;
      return Math.abs(along0 - along1) < 1.2 && along0 > -2 && along0 < 9 && side0 * side1 < 0 && Math.abs(side0 + side1) < 4;
    });
    const at = [...new Set(bars.map((l) => Math.round(((l.x0 - ex) * ox + (l.y0 - ey) * oy) / 2)))];
    if (at.length < 2) continue;
    taken.add(a);
    items.push({ kind: 'CAP', tag: '', box: [ex - 9, ey - 9, ex + 9, ey + 9], at: [ex, ey], line: lineOf(a), scope: scopeOf(a) });
  }

  /* Spray nozzle: hình tam giác kín có đỉnh ở đầu ống */
  const legs = thin.filter((l) => {
    const d = hyp(l.x1 - l.x0, l.y1 - l.y0);
    return d > 6 && d < 34;
  });
  for (const a of anchors) {
    if (!a.out || taken.has(a) || !lineOf(a)) continue;
    const [ox, oy] = a.out;
    const ex = a.x - ox * 17;
    const ey = a.y - oy * 17;
    const rays = legs.flatMap((l) =>
      [
        [l.x0, l.y0, l.x1, l.y1],
        [l.x1, l.y1, l.x0, l.y0],
      ].flatMap(([px, py, qx, qy]) => {
        const along = (px - ex) * ox + (py - ey) * oy;
        if (along < -2 || along > 11 || Math.abs(-(px - ex) * oy + (py - ey) * ox) > 1.6) return [];
        return [{ px, py, qx, qy, go: (qx - px) * ox + (qy - py) * oy, side: -(qx - px) * oy + (qy - py) * ox }];
      })
    );
    const left = rays.find((r) => r.go > 2 && r.side < -4);
    const right = left && rays.find((r) => r.go > 2 && r.side > 4 && hyp(r.px - left.px, r.py - left.py) < 1.2);
    if (!left || !right) continue;
    const base = legs.some((l) => (hyp(l.x0 - left.qx, l.y0 - left.qy) < 1.4 && hyp(l.x1 - right.qx, l.y1 - right.qy) < 1.4) || (hyp(l.x1 - left.qx, l.y1 - left.qy) < 1.4 && hyp(l.x0 - right.qx, l.y0 - right.qy) < 1.4));
    if (!base) continue;
    taken.add(a);
    const xs = [left.px, left.qx, right.qx];
    const ys = [left.py, left.qy, right.qy];
    items.push({ kind: 'NOZZLE', tag: '', box: [Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) + 2, Math.max(...ys) + 2], at: [(left.px + left.qx + right.qx) / 3, (left.py + left.qy + right.qy) / 3], line: lineOf(a), scope: scopeOf(a) });
  }

  /* Van ở đầu nhánh: vạch ngang phía ngoài van là flange bịt */
  for (const v of valves) {
    const a = anchors.find((k) => k.out && v.at && k.x === v.at[0] && k.y === v.at[1]);
    if (!a) continue;
    const [ox, oy] = a.out!;
    v.shut = ticks.some((l) => {
      const s0 = (l.x0 - a.x) * ox + (l.y0 - a.y) * oy;
      const s1 = (l.x1 - a.x) * ox + (l.y1 - a.y) * oy;
      const c0 = -(l.x0 - a.x) * oy + (l.y0 - a.y) * ox;
      const c1 = -(l.x1 - a.x) * oy + (l.y1 - a.y) * ox;
      return Math.abs(s0 - s1) < 1.2 && s0 > 13 && s0 < 24 && c0 * c1 < 0;
    });
  }

  /* Thiết bị có khung tag và đường dẫn: đi theo đường dẫn tới đúng ký hiệu trên ống */
  const wide = net.edges.map((k, i) => ({ k, i })).filter((o) => !o.k.gap);
  for (const it of items) {
    if (it.kind !== 'DEVICE') continue;
    const tip = tagLeader(it.box, thin);
    if (!tip) continue;
    const sym = symbolBox(tip, thin);
    const [x, y] = sym ? [cx(sym), cy(sym)] : tip;
    const reach = sym ? Math.max(sym[2] - sym[0], sym[3] - sym[1]) / 2 + 9 : 12;
    // Đường dẫn chỉ vào một đoạn ngắn giữa hai cặp flange: chính là thân thiết bị (Y-strainer)
    const body = sym ? undefined : wide.map((o) => ({ ...o, d: edgeDist(net, o.k, x, y) })).filter((o) => o.d < 3 && o.k.len > 12 && o.k.len < 46).sort((p, q) => p.d - q.d)[0];
    const gapAt = anchors.filter((a) => a.gap > 0).map((k) => ({ k, d: hyp(k.x - x, k.y - y) })).sort((p, q) => p.d - q.d)[0];
    const endAt = anchors.filter((a) => a.out).map((k) => ({ k, d: hyp(k.x - k.out![0] * 17 - x, k.y - k.out![1] * 17 - y) })).sort((p, q) => p.d - q.d)[0];
    const near = net.edges.map((k, i) => ({ k, i, d: edgeDist(net, k, x, y) })).sort((p, q) => p.d - q.d)[0];
    if (body) put(it, { x: (net.x[body.k.a] + net.x[body.k.b]) / 2, y: (net.y[body.k.a] + net.y[body.k.b]) / 2, edges: [body.i], gap: 1 });
    else if (gapAt && gapAt.d < reach) put(it, gapAt.k);
    else if (endAt && endAt.d < reach) {
      put(it, endAt.k);
      it.at = [endAt.k.x - endAt.k.out![0] * 11, endAt.k.y - endAt.k.out![1] * 11];
    }
    else if (near && near.d < 12) {
      const [fx, fy] = footOn(net, near.k, x, y);
      put(it, { x: fx, y: fy, edges: [near.i], gap: 1 });
    } else continue;
    if (sym) it.at = [x, y];
    if (!it.line) it.line = nearLine(x, y, 46)?.no;
    // Tín hiệu, đồng hồ có đường dẫn chạm vào ống là gắn trên ống
    it.mounted = true;
  }

  /* Côn, thiết bị, tie-in: chỗ gần nhất trên ống */
  for (const it of items) {
    if (it.kind === 'VALVE' || it.kind === 'OPEN' || it.kind === 'CAP' || it.kind === 'NOZZLE' || it.at) continue;
    const x = cx(it.box);
    const y = cy(it.box);
    const reach = it.kind === 'REDUCER' ? 34 : it.kind === 'EQUIP' ? 110 : 95;
    const spots = it.kind === 'REDUCER' ? anchors.filter((a) => a.gap > 8 && a.gap < 34 && !taken.has(a)) : anchors;
    const a = spots.map((k) => ({ k, d: hyp(k.x - x, k.y - y) })).sort((p, q) => p.d - q.d)[0];
    const e = net.edges.map((k) => ({ k, d: edgeDist(net, k, x, y) })).sort((p, q) => p.d - q.d)[0];
    if (a && a.d < reach && (it.kind === 'REDUCER' || a.d < (e?.d ?? Infinity) + 26)) {
      put(it, a.k);
      // Đầu ống chạy thẳng vào vòng tròn: đồng hồ lắp ngay đầu nhánh
      if (it.kind === 'DEVICE' && a.k.out && a.d < 12) it.mounted = true;
      if (it.kind === 'REDUCER') taken.add(a.k);
    } else if (e && e.d < reach) {
      it.line = e.k.no;
      it.scope = scope.length ? e.k.scope : undefined;
    }
    if (!it.line && it.kind === 'DEVICE') it.line = nearLine(it.at?.[0] ?? x, it.at?.[1] ?? y, 46)?.no;
  }

  /* Độ dốc: chữ 1:100 kèm hình nêm đặt sát ống (legend 00002-00: chỗ nào phải có độ dốc thì ghi ra) */
  for (const w of words) {
    const m = w.s.replace(/\s/g, '').match(/^1:(\d{2,4})$/);
    if (!m) continue;
    const e = net.edges.map((k, i) => ({ k, i, d: edgeDist(net, k, w.x, w.y) })).filter((o) => o.k.no).sort((p, q) => p.d - q.d)[0];
    if (!e || e.d > 30) continue;
    items.push({ kind: 'SLOPE', tag: `1:${m[1]}`, box: w.box, at: footOn(net, e.k, w.x, w.y), line: e.k.no, scope: scope.length ? e.k.scope : undefined });
  }

  const open = items.filter((i) => i.kind === 'OPEN');
  const ends = anchors
    .filter((a) => a.out && !taken.has(a) && !open.some((i) => i.at![0] === a.x && i.at![1] === a.y))
    .flatMap((a) => {
      const line = lineOf(a);
      return line ? [{ line, at: [r1(a.x), r1(a.y)] as [number, number], ...(stubLength(net, a.node!) < STUB ? { stub: true } : {}) }] : [];
    });

  const links = new Map<string, [string, string]>();
  net.at.forEach((es) => {
    const names = [...new Set(es.map((i) => net.edges[i].no).filter((n): n is string => Boolean(n)))].sort();
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) links.set(`${names[i]}|${names[j]}`, [names[i], names[j]]);
  });

  for (const [i, { w }] of marks.entries()) {
    const e = underText(w, pipeEdges);
    if (scope.length) labels[i].scope = e >= 0 ? net.edges[e].scope : inScope(w.x, w.y, 16);
  }
  return { v: PID_MAP_V, page, labels, items: items.map(round), links: [...links.values()], ends, notes, marked: scope.length > 0, traced: true };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const round = (i: PidItem): PidItem => ({ ...i, box: i.box.map(r1) as Box, ...(i.at ? { at: [r1(i.at[0]), r1(i.at[1])] as [number, number] } : {}) });
