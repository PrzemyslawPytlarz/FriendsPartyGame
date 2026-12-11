export type AppRoute =
  | { page: 'menu' }
  | { page: 'codex' }
  | { page: 'lobby' }
  | { page: 'host' }
  | { page: 'game'; roomCode: string }
  | { page: 'join'; roomCode?: string }
  | { page: 'controller'; roomCode?: string };

const REDIRECT_STORAGE_KEY = 'ccp_spa_redirect';

export function normalizeBasePath(base: string): string {
  if (!base || base === '/' || base === './') return '';
  let clean = base.trim();
  if (!clean.startsWith('/')) clean = `/${clean}`;
  if (clean.endsWith('/')) clean = clean.slice(0, -1);
  return clean;
}

export function sanitizeRoomCode(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function parseRoutePath(pathname: string, baseUrl = '/'): AppRoute {
  const basePrefix = normalizeBasePath(baseUrl);
  let rel = pathname || '/';
  if (basePrefix && rel.toLowerCase().startsWith(basePrefix.toLowerCase())) {
    rel = rel.slice(basePrefix.length) || '/';
  }

  const segments = rel
    .split('/')
    .map((s) => decodeURIComponent(s).trim())
    .filter((s) => s.length > 0 && s.toLowerCase() !== 'index.html');

  if (segments.length === 0) {
    return { page: 'menu' };
  }

  const head = segments[0].toLowerCase();
  const code = sanitizeRoomCode(segments[1]);

  switch (head) {
    case 'codex':
      return { page: 'codex' };
    case 'lobby':
      return { page: 'lobby' };
    case 'host':
      return { page: 'host' };
    case 'game':
      return code ? { page: 'game', roomCode: code } : { page: 'join' };
    case 'join':
      return code ? { page: 'join', roomCode: code } : { page: 'join' };
    case 'controller':
    case 'controler':
      return code ? { page: 'controller', roomCode: code } : { page: 'controller' };
    default:
      return { page: 'menu' };
  }
}

export function buildRoutePath(route: AppRoute, baseUrl = '/'): string {
  const basePrefix = normalizeBasePath(baseUrl);
  let suffix = '/';
  switch (route.page) {
    case 'menu':
      suffix = '/';
      break;
    case 'codex':
      suffix = '/codex';
      break;
    case 'lobby':
      suffix = '/lobby';
      break;
    case 'host':
      suffix = '/host';
      break;
    case 'game':
      suffix = `/game/${sanitizeRoomCode(route.roomCode)}`;
      break;
    case 'join':
      suffix = route.roomCode ? `/join/${sanitizeRoomCode(route.roomCode)}` : '/join';
      break;
    case 'controller':
      suffix = route.roomCode
        ? `/controller/${sanitizeRoomCode(route.roomCode)}`
        : '/controller';
      break;
  }
  return `${basePrefix}${suffix}`;
}

export class AppRouter {
  private readonly baseUrl: string;
  private listeners: Set<(route: AppRoute) => void> = new Set();
  private current: AppRoute = { page: 'menu' };

  constructor(baseUrl?: string) {
    this.baseUrl =
      baseUrl ??
      (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
        ? import.meta.env.BASE_URL
        : '/');
  }

  public init(): AppRoute {
    if (typeof window === 'undefined') {
      this.current = { page: 'menu' };
      return this.current;
    }

    // Restore clean path if redirected from GitHub Pages 404.html
    try {
      const redirected = window.sessionStorage.getItem(REDIRECT_STORAGE_KEY);
      if (redirected) {
        window.sessionStorage.removeItem(REDIRECT_STORAGE_KEY);
        const restored = redirected.startsWith('/') ? redirected : `/${redirected}`;
        window.history.replaceState(null, '', restored);
      }
    } catch {
      // Ignore storage access errors in private contexts
    }

    this.current = parseRoutePath(window.location.pathname, this.baseUrl);
    window.addEventListener('popstate', () => {
      const next = parseRoutePath(window.location.pathname, this.baseUrl);
      this.current = next;
      for (const fn of this.listeners) fn(next);
    });
    return this.current;
  }

  public getCurrent(): AppRoute {
    return this.current;
  }

  public onChange(fn: (route: AppRoute) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public navigate(route: AppRoute, options: { replace?: boolean; silent?: boolean } = {}): void {
    const nextPath = buildRoutePath(route, this.baseUrl);
    this.current = route;
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      if (options.replace) {
        window.history.replaceState(null, '', nextPath);
      } else {
        window.history.pushState(null, '', nextPath);
      }
    }
    if (!options.silent) {
      for (const fn of this.listeners) fn(route);
    }
  }

  public buildAbsoluteUrl(route: AppRoute): string {
    const path = buildRoutePath(route, this.baseUrl);
    if (typeof window === 'undefined') return path;
    return `${window.location.origin}${path}`;
  }
}
