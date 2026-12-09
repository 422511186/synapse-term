import { describe, expect, it } from 'vitest';

import { createBrowserWindowOptions, resolveTitleBarOverlay } from './electron-window.js';

describe('electron window options', () => {
  it('uses hidden titleBarOverlay on Windows synced to scheme', () => {
    const dark = createBrowserWindowOptions('/preload.cjs', { platform: 'win32', scheme: 'dark' });
    expect(dark.titleBarStyle).toBe('hidden');
    expect(dark.titleBarOverlay).toEqual(resolveTitleBarOverlay('dark'));
    expect(dark.trafficLightPosition).toBeUndefined();

    const light = createBrowserWindowOptions('/preload.cjs', {
      platform: 'win32',
      scheme: 'light',
    });
    expect(light.backgroundColor).toBe('#ffffff');
    expect(light.titleBarOverlay).toEqual(resolveTitleBarOverlay('light'));
  });

  it('keeps hiddenInset and traffic lights on macOS', () => {
    const mac = createBrowserWindowOptions('/preload.cjs', { platform: 'darwin', scheme: 'dark' });
    expect(mac.titleBarStyle).toBe('hiddenInset');
    expect(mac.trafficLightPosition).toEqual({ x: 16, y: 20 });
    expect(mac.titleBarOverlay).toBeUndefined();
  });
});
