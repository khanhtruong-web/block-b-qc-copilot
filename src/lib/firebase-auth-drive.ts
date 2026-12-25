/**
 * Xác thực Gmail cá nhân qua Firebase Authentication (project ops-findings-tracker — Block B Piping QC PWA)
 * kèm quyền Google Drive tối thiểu:
 *  - drive.file: đọc/ghi riêng thư mục đồng bộ Block_B_QC_Sync do app tạo
 *  - drive.readonly: CHỈ ĐỌC các thư mục PDF Test Package người dùng gắn link (tuyệt đối không sửa/xoá file gốc)
 *
 * - Người dùng chung mở link app không bị bắt đăng nhập và không tải SDK Firebase (0 chi phí hiệu năng).
 * - Chỉ email nằm trong danh sách chủ sở hữu (ALLOWED_OWNER_EMAILS) mới bật được chế độ đồng bộ Google Drive.
 * - Hỗ trợ popup trên PC/Android và tự chuyển sang redirect trên iPhone PWA Standalone.
 */
import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';

export const FIREBASE_CONFIG = {
  apiKey: (process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyAFAUytQpGiHw8J2vZpnF-0VM5t6korYFI').trim(),
  authDomain: (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'ops-findings-tracker.firebaseapp.com').trim(),
  projectId: (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'ops-findings-tracker').trim(),
  storageBucket: (process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'ops-findings-tracker.firebasestorage.app').trim(),
  messagingSenderId: (process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '615718009703').trim(),
  appId: (process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:615718009703:web:f2123142e6fb31e28acdc2').trim(),
};

export const DRIVE_API_ENABLE_URL =
  `https://console.cloud.google.com/apis/library/drive.googleapis.com?project=${FIREBASE_CONFIG.projectId}`;

const DEFAULT_OWNER_EMAILS = ['khanhdcn@gmail.com'];
const OWNER_HINT_KEY = 'bbqc_fb_owner_hint_v1';
const OWNER_CACHE_KEY = 'bbqc_fb_owner_user_v1';
const REDIR_FLAG_KEY = 'bbqc_fb_redir_pending_v1';
// Đổi key sang v2 khi bổ sung scope drive.readonly để token cũ (chỉ có drive.file) tự yêu cầu kết nối lại 1 lần
const DRIVE_TOKEN_KEY = 'bbqc_gdrive_token_v2';
export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
] as const;
const TOKEN_TTL_MS = 55 * 60 * 1000; // 55 phút (Google OAuth access token sống 60 phút)

export interface DriveAuthUser {
  email: string;
  name: string;
  picture?: string;
}

export interface DriveSessionInfo {
  configured: boolean;
  authenticated: boolean;
  /** true khi đang có Google Drive access token còn hạn (< 55 phút) */
  driveReady: boolean;
  user?: DriveAuthUser;
  expiresAt?: number;
}

export class UnauthorizedEmailError extends Error {
  constructor(email?: string) {
    super(
      email
        ? `Tài khoản ${email} chưa nằm trong danh sách được cấp quyền đồng bộ. Bạn vẫn dùng app bình thường ở chế độ offline trên máy này.`
        : 'Tài khoản Gmail này chưa nằm trong danh sách được cấp quyền đồng bộ. Bạn vẫn dùng app bình thường ở chế độ offline trên máy này.'
    );
    this.name = 'UnauthorizedEmailError';
  }
}

export class DriveTokenExpiredError extends Error {
  constructor(message = 'Phiên kết nối Google Drive đã hết hạn (60 phút). Bấm "Kết nối lại Drive" để tiếp tục đồng bộ.') {
    super(message);
    this.name = 'DriveTokenExpiredError';
  }
}

export function getAllowedOwnerEmails(): string[] {
  const extra = (process.env.NEXT_PUBLIC_ALLOWED_SYNC_EMAILS || '')
    .split(/[,;\s]+/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set([...DEFAULT_OWNER_EMAILS, ...extra])];
}

export function isAllowedOwnerEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  if (!clean) return false;
  return getAllowedOwnerEmails().includes(clean);
}

/* ---------------- Quản lý Drive Access Token (chỉ giữ trong sessionStorage / RAM) ---------------- */

interface TokenBox {
  token: string;
  expiresAt: number;
  email: string;
}

let memToken: TokenBox | null = null;

function readStoredToken(): TokenBox | null {
  if (memToken && memToken.expiresAt > Date.now() + 60_000) return memToken;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(DRIVE_TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TokenBox>;
    if (parsed.token && parsed.expiresAt && parsed.expiresAt > Date.now() + 60_000) {
      memToken = {
        token: String(parsed.token),
        expiresAt: Number(parsed.expiresAt),
        email: String(parsed.email || ''),
      };
      return memToken;
    }
    window.sessionStorage.removeItem(DRIVE_TOKEN_KEY);
  } catch {}
  return null;
}

export function saveDriveAccessToken(token: string, email: string): number {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  memToken = { token, expiresAt, email };
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(DRIVE_TOKEN_KEY, JSON.stringify(memToken));
    } catch {}
  }
  return expiresAt;
}

export function clearDriveAccessToken(): void {
  memToken = null;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(DRIVE_TOKEN_KEY);
    } catch {}
  }
}

export function getCachedDriveAccessToken(): string | null {
  return readStoredToken()?.token ?? null;
}

export function hasValidDriveToken(): boolean {
  return Boolean(readStoredToken());
}

function saveCachedOwnerUser(user: DriveAuthUser | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      window.localStorage.setItem(OWNER_HINT_KEY, '1');
      window.localStorage.setItem(OWNER_CACHE_KEY, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(OWNER_HINT_KEY);
      window.localStorage.removeItem(OWNER_CACHE_KEY);
    }
  } catch {}
}

function readCachedOwnerUser(): DriveAuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    if (window.localStorage.getItem(OWNER_HINT_KEY) !== '1') return null;
    const raw = window.localStorage.getItem(OWNER_CACHE_KEY);
    if (!raw) return null;
    const u = JSON.parse(raw) as Partial<DriveAuthUser>;
    if (!u.email || !isAllowedOwnerEmail(u.email)) return null;
    return { email: u.email, name: u.name || u.email, picture: u.picture };
  } catch {
    return null;
  }
}

/* ---------------- Lazy Firebase Singletons ---------------- */

let appPromise: Promise<FirebaseApp> | null = null;
let authPromise: Promise<Auth> | null = null;

async function getFirebaseApp(): Promise<FirebaseApp> {
  if (!appPromise) {
    appPromise = (async () => {
      const { getApps, initializeApp } = await import('firebase/app');
      const existing = getApps()[0];
      if (existing) return existing;
      return initializeApp(FIREBASE_CONFIG);
    })();
  }
  return appPromise;
}

async function getFirebaseAuth(): Promise<Auth> {
  if (!authPromise) {
    authPromise = (async () => {
      const [app, authMod] = await Promise.all([getFirebaseApp(), import('firebase/auth')]);
      const auth = authMod.getAuth(app);
      await authMod
        .setPersistence(auth, authMod.indexedDBLocalPersistence)
        .catch(() => authMod.setPersistence(auth, authMod.browserLocalPersistence))
        .catch(() => undefined);
      return auth;
    })();
  }
  return authPromise;
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    Boolean((navigator as unknown as { standalone?: boolean }).standalone)
  );
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/* ---------------- Public Auth API ---------------- */

/**
 * Khôi phục phiên đăng nhập lúc mở app.
 * - Với người dùng chung (chưa từng đăng nhập): trả về ngay trong 0 ms mà không tải Firebase SDK.
 * - Với chủ app đã đăng nhập trước đó (hoặc vừa quay lại từ redirect Google trên iOS): tự khôi phục phiên.
 */
export async function restoreFirebaseDriveSession(): Promise<{
  session: DriveSessionInfo;
  error?: string;
}> {
  if (typeof window === 'undefined') {
    return { session: { configured: true, authenticated: false, driveReady: false } };
  }
  const hasHint = window.localStorage.getItem(OWNER_HINT_KEY) === '1';
  const hadRedir = window.sessionStorage.getItem(REDIR_FLAG_KEY) === '1';

  // Khách mở link dùng chung -> không chạm Firebase, không tốn mạng
  if (!hasHint && !hadRedir) {
    return { session: { configured: true, authenticated: false, driveReady: false } };
  }

  // Đang offline ngoài giàn -> giữ trạng thái đã đăng nhập từ cache local
  if (!navigator.onLine) {
    const cached = readCachedOwnerUser();
    const tok = readStoredToken();
    return {
      session: cached
        ? { configured: true, authenticated: true, driveReady: Boolean(tok), user: cached, expiresAt: tok?.expiresAt }
        : { configured: true, authenticated: false, driveReady: false },
    };
  }

  try {
    const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
    if (hadRedir) window.sessionStorage.removeItem(REDIR_FLAG_KEY);

    // Xử lý kết quả đăng nhập redirect (iPhone PWA / popup bị chặn)
    const redir = await authMod.getRedirectResult(auth).catch(() => null);
    if (redir?.user?.email) {
      const email = redir.user.email.trim().toLowerCase();
      if (!isAllowedOwnerEmail(email)) {
        await auth.signOut().catch(() => undefined);
        clearDriveAccessToken();
        saveCachedOwnerUser(null);
        return {
          session: { configured: true, authenticated: false, driveReady: false },
          error: new UnauthorizedEmailError(email).message,
        };
      }
      const user: DriveAuthUser = {
        email,
        name: (redir.user.displayName || email.split('@')[0]).trim(),
        picture: redir.user.photoURL || undefined,
      };
      saveCachedOwnerUser(user);
      const oauthCred = authMod.GoogleAuthProvider.credentialFromResult(redir);
      const expiresAt = oauthCred?.accessToken ? saveDriveAccessToken(oauthCred.accessToken, email) : readStoredToken()?.expiresAt;
      return {
        session: {
          configured: true,
          authenticated: true,
          driveReady: Boolean(oauthCred?.accessToken || hasValidDriveToken()),
          user,
          expiresAt,
        },
      };
    }

    if (typeof auth.authStateReady === 'function') {
      await auth.authStateReady().catch(() => undefined);
    }

    const fbUser = auth.currentUser;
    if (fbUser?.email && isAllowedOwnerEmail(fbUser.email)) {
      const email = fbUser.email.trim().toLowerCase();
      const user: DriveAuthUser = {
        email,
        name: (fbUser.displayName || email.split('@')[0]).trim(),
        picture: fbUser.photoURL || undefined,
      };
      saveCachedOwnerUser(user);
      const tok = readStoredToken();
      return {
        session: {
          configured: true,
          authenticated: true,
          driveReady: Boolean(tok),
          user,
          expiresAt: tok?.expiresAt,
        },
      };
    }

    // Nếu không còn phiên Firebase (hoặc bị đổi sang email lạ)
    if (fbUser?.email && !isAllowedOwnerEmail(fbUser.email)) {
      await auth.signOut().catch(() => undefined);
    }
    saveCachedOwnerUser(null);
    clearDriveAccessToken();
    return { session: { configured: true, authenticated: false, driveReady: false } };
  } catch {
    const cached = readCachedOwnerUser();
    const tok = readStoredToken();
    return {
      session: cached
        ? { configured: true, authenticated: true, driveReady: Boolean(tok), user: cached, expiresAt: tok?.expiresAt }
        : { configured: true, authenticated: false, driveReady: false },
    };
  }
}

/**
 * Đăng nhập Gmail cá nhân hoặc kết nối lại quyền Google Drive (1 chạm).
 * Trả về `null` khi trình duyệt đang chuyển trang redirect (iOS PWA Standalone).
 */
export async function signInGoogleDrive(opts?: {
  selectAccount?: boolean;
  loginHint?: string;
}): Promise<DriveSessionInfo | null> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    throw new Error('Máy đang offline — cần kết nối mạng một lần để đăng nhập Gmail.');
  }
  const [auth, authMod] = await Promise.all([getFirebaseAuth(), import('firebase/auth')]);
  const provider = new authMod.GoogleAuthProvider();
  for (const scope of DRIVE_SCOPES) provider.addScope(scope);
  const customParams: Record<string, string> = {};
  if (opts?.loginHint) customParams.login_hint = opts.loginHint;
  if (opts?.selectAccount) customParams.prompt = 'select_account';
  if (Object.keys(customParams).length) provider.setCustomParameters(customParams);

  if (isStandalonePwa() && isIosDevice()) {
    window.sessionStorage.setItem(REDIR_FLAG_KEY, '1');
    await authMod.signInWithRedirect(auth, provider);
    return null;
  }

  try {
    const cred = await authMod.signInWithPopup(auth, provider);
    const email = (cred.user.email || '').trim().toLowerCase();
    if (!email || !isAllowedOwnerEmail(email)) {
      await auth.signOut().catch(() => undefined);
      clearDriveAccessToken();
      saveCachedOwnerUser(null);
      throw new UnauthorizedEmailError(email);
    }
    const user: DriveAuthUser = {
      email,
      name: (cred.user.displayName || email.split('@')[0]).trim(),
      picture: cred.user.photoURL || undefined,
    };
    saveCachedOwnerUser(user);
    const oauthCred = authMod.GoogleAuthProvider.credentialFromResult(cred);
    if (!oauthCred?.accessToken) {
      throw new Error('Google chưa cấp quyền truy cập Google Drive. Vui lòng thử lại và chọn Cho phép.');
    }
    const expiresAt = saveDriveAccessToken(oauthCred.accessToken, email);
    return {
      configured: true,
      authenticated: true,
      driveReady: true,
      user,
      expiresAt,
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/cancelled-popup-request'
    ) {
      window.sessionStorage.setItem(REDIR_FLAG_KEY, '1');
      await authMod.signInWithRedirect(auth, provider);
      return null;
    }
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Bạn đã đóng cửa sổ đăng nhập Google.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        `Domain "${window.location.hostname}" chưa được thêm trong Firebase Console → Authentication → Settings → Authorized domains.`
      );
    }
    throw err;
  }
}

export async function signOutFirebaseDrive(): Promise<void> {
  clearDriveAccessToken();
  saveCachedOwnerUser(null);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(REDIR_FLAG_KEY);
    } catch {}
  }
  try {
    const auth = await getFirebaseAuth();
    await auth.signOut();
  } catch {}
}
