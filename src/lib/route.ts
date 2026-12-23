/**
 * Xếp các vị trí theo thứ tự đi dọc ống, để người kiểm cầm bản in đi từ đầu này sang đầu kia mà không phải nhảy qua lại.
 * Bản vẽ ISO không ghi thứ tự, nên nối mỗi điểm với điểm sát nó nhất thành một cây rồi đi hết cây từ một đầu ống.
 */
import type { IsoSheet, IsoSpot } from '@/lib/iso-parser';

const cache = new WeakMap<IsoSheet, Map<string, number>>();

const at = (s: IsoSpot): [number, number] => s.at ?? [(s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2];

/** Id vị trí → số thứ tự dọc ống */
export function routeOrder(sheet: IsoSheet): Map<string, number> {
  const hit = cache.get(sheet);
  if (hit) return hit;
  const spots = sheet.spots.filter((s) => s.kind !== 'REVISION' && s.kind !== 'NOTE');
  const n = spots.length;
  const order = new Map<string, number>();
  if (n) {
    const p = spots.map(at);
    const near: number[][] = spots.map(() => []);
    const dist = new Array<number>(n).fill(Infinity);
    const from = new Array<number>(n).fill(-1);
    const done = new Array<boolean>(n).fill(false);
    dist[0] = 0;
    for (let k = 0; k < n; k++) {
      let i = -1;
      for (let j = 0; j < n; j++) if (!done[j] && (i < 0 || dist[j] < dist[i])) i = j;
      done[i] = true;
      if (from[i] >= 0) {
        near[i].push(from[i]);
        near[from[i]].push(i);
      }
      for (let j = 0; j < n; j++) {
        if (done[j]) continue;
        const d = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]);
        if (d < dist[j]) [dist[j], from[j]] = [d, i];
      }
    }
    const gap = (i: number, j: number) => Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]);
    /** đầu xa nhất tính từ một điểm, theo đường ống */
    const far = (root: number): number => {
      let best = root;
      const len = new Array<number>(n).fill(-1);
      len[root] = 0;
      const stack = [root];
      while (stack.length) {
        const i = stack.pop()!;
        if (len[i] > len[best]) best = i;
        for (const j of near[i]) {
          if (len[j] >= 0) continue;
          len[j] = len[i] + gap(i, j);
          stack.push(j);
        }
      }
      return best;
    };
    // Hai đầu xa nhau nhất của tuyến; bắt đầu từ đầu có ghi line nối vào hoặc cờ giới hạn
    const a = far(0);
    const b = far(a);
    const starts = (i: number) => spots.some((s) => (s.kind === 'CONTINUATION' || s.kind === 'LIMIT') && Math.hypot(at(s)[0] - p[i][0], at(s)[1] - p[i][1]) < 40);
    const root = !starts(a) && starts(b) ? b : a;
    const depth = new Array<number>(n).fill(0);
    const kids: number[][] = spots.map(() => []);
    const seen = [root];
    const parent = new Array<number>(n).fill(-1);
    for (let k = 0; k < seen.length; k++) {
      const i = seen[k];
      for (const j of near[i]) {
        if (j === parent[i]) continue;
        parent[j] = i;
        kids[i].push(j);
        seen.push(j);
      }
    }
    for (const i of [...seen].reverse()) for (const j of kids[i]) depth[i] = Math.max(depth[i], depth[j] + gap(i, j));
    // Gặp nhánh thì đi nhánh ngắn trước rồi mới đi tiếp ống chính
    const stack = [root];
    while (stack.length) {
      const i = stack.pop()!;
      order.set(spots[i].id, order.size);
      stack.push(...[...kids[i]].sort((x, y) => depth[y] - depth[x]));
    }
  }
  cache.set(sheet, order);
  return order;
}
