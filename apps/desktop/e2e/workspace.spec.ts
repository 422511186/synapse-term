import { expect, test } from '@playwright/test';

test('renders the terminal-only Synapse Term workspace', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?sessions=2');

  await expect(page.locator('.prototype-shell')).toBeVisible();
  await expect(page.getByText('Synapse Term', { exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'session 1 Git Bash', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'session 2 Git Bash', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '新建终端会话', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '全部会话', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '设置', exact: true })).toBeVisible();

  await expect(page.locator('.agent-driver-strip')).toHaveCount(0);
  await expect(page.locator('.agent-panel')).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: '共享并复制当前 Session ID', exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('button', { name: '提示词历史', exact: true })).toHaveCount(0);

  await expect(page.locator('#active-terminal-panel .xterm:visible')).toBeVisible();
  await expect(page.locator('#active-terminal-panel .terminal-host:visible')).toHaveCSS(
    'font-family',
    /JetBrains Mono/i,
  );
});

test('opens the categorized settings workspace with menu navigation', async ({ page }) => {
  await page.goto('/?sessions=1');
  await page.getByRole('button', { name: '设置', exact: true }).click();

  const workspace = page.getByTestId('settings-workspace');
  await expect(workspace).toBeVisible();

  const nav = workspace.getByRole('navigation', { name: '设置分类' });
  await expect(nav.getByRole('button')).toHaveText(['外观', 'MCP 服务', '通用']);
  await expect(nav.getByRole('button', { name: '外观', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(workspace.getByTestId('theme-settings-section')).toBeVisible();
  await expect(workspace.getByLabel('终端文字 红 输入')).not.toBeVisible();

  await nav.getByRole('button', { name: '通用', exact: true }).click();
  await expect(workspace.getByRole('region', { name: '终端显示' })).toBeVisible();
  const generalSections = await workspace.locator('.settings-panel > section').allTextContents();
  expect(generalSections[0]).toContain('软件更新');
  expect(generalSections[1]).toContain('终端显示');
  const probeEchoToggle = workspace.getByLabel('隐藏自动 Probe 回显');
  await expect(probeEchoToggle).toBeChecked();
  await probeEchoToggle.uncheck();
  await expect(probeEchoToggle).not.toBeChecked();
  await expect(workspace.getByText('Probe 仍会写入当前 PTY')).toBeVisible();
  await expect(workspace.getByRole('region', { name: 'MCP 服务' })).toHaveCount(0);

  // Switching to the MCP category reveals the MCP settings panel.
  await nav.getByRole('button', { name: /MCP 服务/ }).click();
  await expect(nav.getByRole('button', { name: /MCP 服务/ })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(workspace.getByRole('region', { name: 'MCP 服务' })).toBeVisible();
  await expect(workspace.getByRole('region', { name: '内嵌 MCP Server' })).toBeVisible();
  await expect(workspace.getByLabel('MCP 服务端口')).toHaveValue('4739');
  await expect(workspace.getByText('启用本机 MCP 端点')).toBeVisible();
  await expect(workspace.getByRole('button', { name: '服务商配置' })).toHaveCount(0);

  await workspace.getByRole('button', { name: '返回工作区' }).click();
  await expect(page.locator('.prototype-shell')).toBeVisible();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(nav.getByRole('button', { name: 'MCP 服务', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('creates a session from the new session modal', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '新建终端会话', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: '新建终端会话' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '创建会话', exact: true }).click();

  await expect(page.getByRole('tab', { name: '终端 1 Zsh', exact: true })).toBeVisible();
  await expect(page.getByLabel('终端 1 终端')).toBeVisible();
});

test('creates a session from the quick-add empty state', async ({ page }) => {
  await page.goto('/');
  const quickAdd = page.getByRole('button', { name: '快速新建终端会话', exact: true });
  await expect(quickAdd).toBeVisible();
  await quickAdd.click();

  const dialog = page.getByRole('dialog', { name: '新建终端会话' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '创建会话', exact: true }).click();

  await expect(page.getByRole('tab', { name: '终端 1 Zsh', exact: true })).toBeVisible();
  await expect(page.getByLabel('终端 1 终端')).toBeVisible();
});

test('keeps terminal content when switching tabs', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '快速新建终端会话', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: '新建终端会话' });
  await dialog.getByRole('button', { name: '创建会话', exact: true }).click();
  await expect(page.getByRole('tab', { name: '终端 1 Zsh', exact: true })).toBeVisible();
  await expect(
    page.locator('#active-terminal-panel .xterm-accessibility-tree:visible'),
  ).toContainText('终端 1 已就绪');

  await page.getByRole('button', { name: '新建终端会话', exact: true }).click();
  dialog = page.getByRole('dialog', { name: '新建终端会话' });
  await dialog.getByRole('button', { name: '创建会话', exact: true }).click();
  await expect(page.getByRole('tab', { name: '终端 2 Zsh', exact: true })).toBeVisible();

  await page.getByRole('tab', { name: '终端 1 Zsh', exact: true }).click();
  await expect(
    page.locator('#active-terminal-panel .xterm-accessibility-tree:visible'),
  ).toContainText('终端 1 已就绪');
});

test('switches theme mode and custom terminal colors from settings', async ({ page }) => {
  await page.goto('/?sessions=1');
  const rootVar = (name: string): Promise<string> =>
    page.evaluate(
      (prop) => getComputedStyle(document.documentElement).getPropertyValue(prop),
      name,
    );
  const rootBackground = (): Promise<string> => rootVar('--background');
  const rootForeground = (): Promise<string> => rootVar('--foreground');

  await expect.poll(rootBackground).toBe('#09090b');

  await page.getByRole('button', { name: '设置', exact: true }).click();
  const workspace = page.getByTestId('settings-workspace');
  const nav = workspace.getByRole('navigation', { name: '设置分类' });
  await nav.getByRole('button', { name: /外观/ }).click();
  const themeSection = workspace.getByTestId('theme-settings-section');
  await expect(themeSection).toBeVisible();
  await expect(themeSection.getByText('跟随系统', { exact: true })).toBeVisible();

  // Switch to the light scheme and verify the CSS variables repaint.
  await themeSection.getByText('浅色', { exact: true }).click();
  await expect.poll(rootBackground).toBe('#ffffff');
  await expect.poll(rootForeground).toBe('#09090b');

  // Enabling the custom palette on a light scheme must seed readable core
  // colors (dark foreground on light background) instead of keeping the
  // default dark values, otherwise terminal text would be invisible.
  await themeSection.getByLabel('启用自定义配色').check();
  await expect.poll(rootBackground).toBe('#ffffff');
  await expect.poll(rootForeground).toBe('#09090b');

  // Set the custom background color; the foreground stays readable.
  await themeSection.getByLabel('背景色 选择器').fill('#123456');
  await expect.poll(rootBackground).toBe('#123456');
  await expect(themeSection.getByRole('figure', { name: '终端配色预览' })).toHaveCSS(
    'background-color',
    'rgb(18, 52, 86)',
  );

  // Reset core colors back to the active scheme and keep customization enabled.
  await themeSection.getByRole('button', { name: '重置核心配色' }).click();
  await expect.poll(rootBackground).toBe('#ffffff');
  await expect.poll(rootForeground).toBe('#09090b');
  await expect(themeSection.getByLabel('启用自定义配色')).toBeChecked();
  await expect(themeSection.getByLabel('背景色 输入')).toHaveValue('#ffffff');

  // Customize a terminal ANSI color; the reset control appears and clears it.
  const redInput = themeSection.getByLabel('终端文字 红 输入');
  await expect(redInput).not.toBeVisible();
  await themeSection.locator('summary').filter({ hasText: '终端文字配色' }).click();
  await redInput.fill('#ff0000');
  await expect(redInput).toHaveValue('#ff0000');
  const resetButton = themeSection.getByRole('button', { name: '恢复默认终端文字配色' });
  await expect(resetButton).toBeVisible();
  await resetButton.click();
  await expect(themeSection.getByRole('button', { name: '恢复默认终端文字配色' })).toHaveCount(0);

  await workspace.getByRole('button', { name: '返回工作区' }).click();
  await expect(page.locator('.prototype-shell')).toBeVisible();
});

test('keeps settings controls within a narrow light-scheme viewport', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 820 });
  await page.goto('/?sessions=1');
  await page.getByRole('button', { name: '设置', exact: true }).click();
  const workspace = page.getByTestId('settings-workspace');
  await workspace.getByRole('button', { name: /外观/ }).click();
  const themeSection = workspace.getByTestId('theme-settings-section');
  await themeSection.getByText('浅色', { exact: true }).click();

  await expect(workspace).toBeVisible();
  await expect(themeSection).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(420);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollHeight))
    .toBeLessThanOrEqual(820);
});

test('preserves terminal content across settings round-trip and supports explicit Ctrl+F search', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: '快速新建终端会话', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '新建终端会话' });
  await dialog.getByLabel('Session Alias').press('Enter');
  await expect(page.getByRole('tab', { name: '终端 1 Zsh', exact: true })).toBeVisible();

  // Search box must NOT appear before Ctrl+F
  await expect(page.getByLabel('搜索终端输出')).toHaveCount(0);

  // Visit Settings and return: terminal content stays intact
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(page.getByTestId('settings-workspace')).toBeVisible();
  await page.getByRole('button', { name: '返回工作区' }).click();
  await expect(
    page.locator('#active-terminal-panel .xterm-accessibility-tree:visible'),
  ).toContainText('终端 1 已就绪');

  // Open explicit search with Ctrl+F, search, then close with Escape
  await page.keyboard.press('Control+f');
  const searchInput = page.getByLabel('搜索终端输出');
  await expect(searchInput).toBeVisible();
  await expect(searchInput).toBeFocused();
  await searchInput.fill('终端 1');
  await searchInput.press('Enter');
  await searchInput.press('Escape');
  await expect(searchInput).toHaveCount(0);
});

test('closes popover when opening modals, disables empty close ranges, and shows exited session banner', async ({
  page,
}) => {
  await page.goto('/?sessions=2&stale=1');

  // Single-sided tab range items are disabled appropriately
  await page
    .getByRole('tab', { name: 'session 1 Git Bash', exact: true })
    .click({ button: 'right' });
  const menu = page.getByRole('menu', { name: '会话操作菜单' });
  await expect(menu.getByRole('menuitem', { name: '关闭左侧所有' })).toBeDisabled();
  await expect(menu.getByRole('menuitem', { name: '关闭右侧所有' })).toBeEnabled();
  await page.keyboard.press('Escape');

  // Open AllSessionsPopover and switch to the failed session to see ended banner
  await page.getByRole('button', { name: '全部会话', exact: true }).click();
  const popover = page.getByRole('dialog', { name: '全部会话' });
  await expect(popover).toBeVisible();
  await popover.getByRole('option', { name: 'session 1 Git Bash', exact: true }).click();
  await expect(page.getByTestId('session-ended-banner')).toBeVisible();

  // Opening NewSessionModal while AllSessionsPopover is open closes popover cleanly
  await page.getByRole('button', { name: '全部会话', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '全部会话' })).toBeVisible();
  await page.getByRole('button', { name: '新建终端会话', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '全部会话' })).toHaveCount(0);
  const newDialog = page.getByRole('dialog', { name: '新建终端会话' });
  await expect(newDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(newDialog).toHaveCount(0);
});
