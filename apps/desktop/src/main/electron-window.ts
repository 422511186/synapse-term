export interface TitleBarOverlayOptions {
  color: string;
  symbolColor: string;
  height: number;
}

export interface DesktopBrowserWindowOptions {
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  show: boolean;
  autoHideMenuBar: boolean;
  backgroundColor: string;
  icon?: string;
  titleBarStyle: 'hidden' | 'hiddenInset';
  titleBarOverlay?: TitleBarOverlayOptions;
  trafficLightPosition?: { x: number; y: number };
  webPreferences: {
    preload: string;
    sandbox: true;
    contextIsolation: true;
    nodeIntegration: false;
  };
}

export interface RetainableDesktopWindow {
  once(event: 'closed', listener: () => void): unknown;
}

export class DesktopWindowRegistry<
  Window extends RetainableDesktopWindow = RetainableDesktopWindow,
> {
  readonly #windows = new Set<Window>();

  get size(): number {
    return this.#windows.size;
  }

  retain(window: Window): Window {
    this.#windows.add(window);
    window.once('closed', () => this.#windows.delete(window));
    return window;
  }
}

// Keeps the native window surface in sync with the effective theme scheme so the
// initial paint and the title bar match the Renderer background.
export function resolveWindowBackgroundColor(scheme: 'light' | 'dark'): string {
  return scheme === 'light' ? '#ffffff' : '#09090b';
}

export function resolveTitleBarOverlay(scheme: 'light' | 'dark'): TitleBarOverlayOptions {
  return scheme === 'light'
    ? { color: '#ffffff', symbolColor: '#18181b', height: 48 }
    : { color: '#09090b', symbolColor: '#fafafa', height: 48 };
}

export function createBrowserWindowOptions(
  preloadPath: string,
  options: {
    platform?: NodeJS.Platform;
    scheme?: 'light' | 'dark';
    icon?: string | undefined;
  } = {},
): DesktopBrowserWindowOptions {
  const platform = options.platform ?? process.platform;
  const scheme = options.scheme ?? 'dark';
  const isWin = platform === 'win32';
  return {
    width: 1440,
    height: 900,
    minWidth: 360,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    // Match the Renderer Header so native controls live on the same surface.
    backgroundColor: resolveWindowBackgroundColor(scheme),
    ...(options.icon === undefined ? {} : { icon: options.icon }),
    titleBarStyle: isWin ? 'hidden' : 'hiddenInset',
    ...(isWin
      ? { titleBarOverlay: resolveTitleBarOverlay(scheme) }
      : {
          // Center the 12px traffic lights in the 56px Header instead of leaving them
          // visually detached at the top edge.
          trafficLightPosition: { x: 16, y: 20 },
        }),
    webPreferences: {
      preload: preloadPath,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  };
}
