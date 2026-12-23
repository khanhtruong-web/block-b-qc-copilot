/**
 * Ảnh từng trang của tài liệu chuẩn (00003-00, 00002-00) và bảng piping class đặt sẵn trên máy chủ, đã mã hoá AES-GCM.
 * Hồ sơ đóng dấu CONFIDENTIAL nên link công khai chỉ mang bản mã hoá; mở được khi máy có mã đội.
 * Mã đội đi theo link chia sẻ ở phần sau dấu # (trình duyệt không gửi phần này lên máy chủ) hoặc gõ tay một lần.
 */
import { PageImage, StdLibrary, listImagePages, saveImage, stdPack } from '@/lib/db';

export type StdPageDoc = 'SUP' | 'PMS';

/** Phải khớp scripts/std-pages.py */
const SALT = 'block-b-qc/std-pages/v1';
const ROUNDS = 250_000;
const DIR: Record<StdPageDoc, string> = { SUP: 'sup-N01', PMS: 'pms-N01' };
/** Rev của ảnh trên máy chủ: tài liệu người dùng nạp Rev khác thì không lấy ảnh này */
const HOSTED_REV: Record<StdPageDoc, string> = { SUP: 'N01', PMS: 'N01' };
export const hostedOk = (std: StdLibrary, id: StdPageDoc) => (id === 'SUP' ? std.sup : std.pms)?.rev === HOSTED_REV[id];
export const HOSTED_MB: Record<StdPageDoc, number> = { SUP: 23, PMS: 6 };

const STORE = 'block_b_qc_team_code';
const tidy = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
const shown = (code: string) => tidy(code).replace(/(.{4})(?=.)/g, '$1-');

let known: { code: string; key: Promise<CryptoKey> } | null = null;

export function teamCode(): string {
  try {
    return localStorage.getItem(STORE) ?? '';
  } catch {
    return known ? shown(known.code) : '';
  }
}

function keyFor(code: string): Promise<CryptoKey> {
  const c = tidy(code);
  if (known?.code !== c) {
    const enc = new TextEncoder();
    const key = crypto.subtle
      .importKey('raw', enc.encode(c), 'PBKDF2', false, ['deriveKey'])
      .then((k) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(SALT), iterations: ROUNDS }, k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']));
    known = { code: c, key };
  }
  return known!.key;
}

const watchers = new Set<() => void>();

/** Cho useSyncExternalStore: gõ mã ở đâu thì mọi màn hình biết ngay */
export function watchCode(cb: () => void): () => void {
  watchers.add(cb);
  return () => watchers.delete(cb);
}
export const hasCode = () => Boolean(teamCode());

export class BadCode extends Error {}

async function unlock(where: string, code: string): Promise<Uint8Array<ArrayBuffer>> {
  let res: Response;
  try {
    res = await fetch(`/std/p/${where}.bin`);
  } catch {
    throw new Error('Trang này chưa lưu trên máy và máy đang mất mạng. Khi có mạng, vào mục Gói, bấm “Tải hết để dùng khi mất mạng”.');
  }
  if (!res.ok) throw new Error(`Không tải được ${where} (lỗi ${res.status})`);
  const data = new Uint8Array(await res.arrayBuffer());
  try {
    const key = await keyFor(code);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.subarray(0, 12), additionalData: new TextEncoder().encode(where) }, key, data.subarray(12)));
  } catch {
    throw new BadCode('Mã đội không đúng');
  }
}

async function download(doc: StdPageDoc, page: number, code: string): Promise<PageImage> {
  const plain = await unlock(`${DIR[doc]}/${page}`, code);
  return { packId: stdPack(doc), page, w: (plain[0] << 8) | plain[1], h: (plain[2] << 8) | plain[3], blob: new Blob([plain.slice(4)], { type: 'image/webp' }) };
}

/** null khi máy chưa có mã đội */
export async function hostedPage(doc: StdPageDoc, page: number): Promise<PageImage | null> {
  const code = teamCode();
  if (!code) return null;
  const image = await download(doc, page, code);
  await saveImage(image);
  return image;
}

/** Số liệu bóc sẵn đi kèm mã đội: bảng piping class 00002-00, ý kiến COMPANY trên bản Code 2. null khi máy chưa có mã */
export async function hostedData<T>(doc: StdPageDoc, v: number): Promise<T | null> {
  const code = teamCode();
  return code ? (JSON.parse(new TextDecoder().decode(await unlock(`${DIR[doc]}/data-${v}`, code))) as T) : null;
}

/** Thử mã trên trang đầu rồi mới lưu */
export async function applyCode(input: string): Promise<void> {
  const code = tidy(input);
  if (code.length < 12) throw new BadCode('Mã đội gồm 16 chữ và số');
  await download('SUP', 1, code);
  try {
    localStorage.setItem(STORE, shown(code));
  } catch {
    // Trình duyệt chặn lưu: mã vẫn dùng được tới khi đóng app
  }
  watchers.forEach((f) => f());
}

/** Link mở app kèm mã: gửi cho đội là mở được mọi bản vẽ chuẩn, không cần đăng nhập */
export const teamLink = (): string => `${location.origin}/${teamCode() ? `#k=${teamCode()}` : ''}`;

export const codeInUrl = (): string => decodeURIComponent(location.hash.match(/[#&]k=([^&]+)/)?.[1] ?? '');

/** Tải trước cả tài liệu; chạy lại thì tiếp từ chỗ dừng */
export async function downloadAll(doc: StdPageDoc, total: number, signal: AbortSignal, onStep: (done: number) => void): Promise<void> {
  const code = teamCode();
  if (!code) throw new BadCode('Máy này chưa có mã đội');
  const have = new Set(await listImagePages(stdPack(doc)));
  const todo = Array.from({ length: total }, (_, i) => i + 1).filter((n) => !have.has(n));
  let done = total - todo.length;
  onStep(done);
  const work = async () => {
    for (let n = todo.shift(); n !== undefined; n = todo.shift()) {
      if (signal.aborted) return;
      await saveImage(await download(doc, n, code));
      onStep(++done);
    }
  };
  await Promise.all([work(), work(), work(), work()]);
}
