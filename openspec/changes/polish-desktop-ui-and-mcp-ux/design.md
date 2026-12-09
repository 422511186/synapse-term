# Design

## Context

本次变更是基于静态代码审查、浏览器 Mock 实测与真实 Windows Electron 实机验证后汇总的 P0–P3 桌面 UI/UX 优化闭环。所有动机与范围见 `proposal.md`，外部可观察契约见各 delta spec。实现必须严格遵守仓库硬边界：Renderer 只通过受限 preload API 通信；Session 为传输无关的本地 PTY；不持久化 Session 或终端输出；保持本地单用户边界。

## Goals / Non-Goals

**Goals:**
- 消除终端实例的意外销毁重建与焦点丢失，补齐搜索、退出态善后、快捷键、字号缩放与链接点击。
- 打通 MCP 审批的后台触达（桌面通知 + 重连同步）、审批卡片信息完整度（Alias、倒计时、排队数、焦点接管）、Sharing 工作区可见性与就地取消、外部执行一键中断。
- 解决已确认的视觉与布局缺陷（`ShareDialog` 600px 裁切、`AllSessionsPopover` 层级/透字、Tab 原生滚动条与窄窗排版、深色 ANSI 0 号色隐身、Windows 双顶栏、设置页细节与重复 CSS 打包）。

**Non-Goals:**
- 不引入分屏（Split Pane）、自定义快捷键编辑器、SSH 主机书签、凭据库或 Session 持久化。
- 不修改 `screenReaderMode: true`（已确认 Playwright E2E 的 `.xterm-accessibility-tree:visible` 与 Windows UI Automation 依赖该模式）。
- 不新增第三方 npm 依赖（终端链接点击使用 `@xterm/xterm` 内置 `registerLinkProvider`）。

## Decisions

1. **工作区保活与 `TerminalView` 生命周期稳定化**
   - 选择：将 `TerminalView` 首次挂载时读取的 `initialEvents` 收敛为 ref（`initialEventsRef`），不再作为创建 xterm 实例 `useEffect` 的依赖；同时在 `app.tsx` 中用 `hidden`（而非条件卸载）隐藏工作区、将 `SettingsWorkspace` 作为覆盖层展示。
   - 替代方案：仅从 `useEffect` 依赖移除 `initialEvents` 但仍条件卸载工作区。否决：切一次设置仍会丢失 alt-screen（如 `vim`/`htop`）与光标状态。
   - 边界与焦点：在 `TerminalView` 接收 `active`、`fontSize`、`searchCommand` 等明确受控 props，仅在 `active` 变为 `true` 且无模态框/搜索框抢焦时调用 `terminal.focus()`；字体大小变化只更新 `terminal.options.fontSize` 并重新 `fit.fit()`，不重建实例。

2. **显式活动 Tab 搜索与原生链接提供器**
   - 选择：取消全局 `window.dispatchEvent('terminal-search')` 与悬浮容器 `opacity-0 group-hover:opacity-100`，改由 `App` 维护 `searchOpen`、`searchQuery` 及单调递增的导航请求（`next` / `prev`），仅下发给当前 `activeSession` 对应的 `TerminalView`，通过 `@xterm/addon-search` 的 `onDidChangeResults` 回传 `{ resultIndex, resultCount }`。链接点击使用 xterm 内置 `registerLinkProvider` 匹配 `https?://` 并调用 `window.open(uri, '_blank', 'noopener')`，复用 `electron-main.ts` 已有的 `setWindowOpenHandler` 安全放行策略。
   - 替代方案：引入 `@xterm/addon-web-links`。否决：按最小依赖原则，原生 `registerLinkProvider` 约 25 行即可覆盖 `http/https` 且零新依赖。

3. **审批队列元数据扩展与后台通知 / 重连同步**
   - 选择：在 `packages/mcp-runtime` 的 `ApprovalQueue` 中为正在展示的 `VisibleApprovalRequest` 增加可选字段 `expiresAt?: number`（毫秒时间戳）与 `pendingCount?: number`（队列中尚未展示的后续数量），并在队列增减时向监听方提供更新；`McpController` 暴露 `getPendingApproval()`；新增只读 IPC `mcp:get-pending-approval` 经 `preload-api.ts` 暴露给 Renderer。Electron Main 在 `broadcast('mcp:approval')` 时，若无聚焦窗口或无打开窗口，通过 Electron `Notification`（检查 `Notification.isSupported()`）发送通知，点击后恢复/聚焦窗口或在 macOS 无窗时新建窗口。
   - 替代方案：在 Renderer 侧猜 60s 倒计时且不做主进程查询。否决：环境变量 `SYNAPSE_TERM_MCP_APPROVAL_TIMEOUT_MS` 可覆盖超时，且窗口重开后无法恢复挂起的审批卡片。

4. **工作区 Sharing 状态同步**
   - 选择：在 `App` 维护 `sharedSessionIds: Set<string>`，初始化时调用 `api.mcp.listSharedSessions()`，在 `shareSession`、`unshareSession`、会话关闭、从 Settings 返回工作区以及 `session:changed` 时同步刷新（`SettingsWorkspace` 的取消共享/吊销/停用回调同步通知 `App` 刷新）。
   - 替代方案：在 Main 新增 `mcp:shared-changed` 广播通道。当前 Renderer 已掌握全部触发点且 `SettingsWorkspace` 可经回调同步 `App`，必要时再在 `electron-main.ts` 补广播；先用零新事件通道方案保持接口最小（若 `mcpController` 外部触发清理如 PTY 退出，由 `session:changed` 驱动刷新）。

5. **Windows 融合单顶栏（`titleBarOverlay`）与双平台兼容**
   - 选择：在 `electron-window.ts` 按 `platform === 'win32'` 区分配置：Windows 使用 `titleBarStyle: 'hidden'` + `titleBarOverlay: { color, symbolColor, height: 48 }`，macOS 保持原有 `titleBarStyle: 'hiddenInset'` 与 `trafficLightPosition`；`electron-main.ts` 在 `applyTheme` 时同步调用 `window.setTitleBarOverlay(...)`；Renderer 依据 `api.platform === 'win32'` 设置 `data-desktop-platform="win32"`，在顶栏右侧为 Windows 原生控制按钮预留 `padding-right: 138px` 并声明 `-webkit-app-region: drag` / 交互控件 `no-drag`。
   - 替代方案：继续保留 Windows 原生标题栏。否决：Windows 上会叠加双标题栏并浪费 ~32px 垂直空间，且无法消除重复标题。

6. **样式去重与设置页视觉收敛**
   - 选择：移除 `renderer-main.tsx` 中与 `styles.css` 重复的 `./prototype-tailwind.css` 和 `./prototype-fonts.css` 导入，保留 `styles.css` 内的唯一 `@import` 入口；修改 `theme-palette.ts` 中深色 ANSI `black` 为 `#52525b`（在 `#000000` 上对比度约 2.7:1 以上且明显区别于 `#71717a` 的 `brightBlack` 与背景，保证黑字可读同时保持“暗黑”色相语义）；`ThemeSettingsView` 在未启用自定义时显示 `SCHEME_CORE_PALETTES[scheme]`，并将 16 色网格在宽屏改为 2 列。

## Risks / Trade-offs

- **风险**：修改 `NewSessionModal` 主按钮文案（`创建并连接` -> `创建会话`）及搜索框触发方式会影响现有 E2E 选择器。
  - **缓解**：同一变更内同步更新 `apps/desktop/e2e/workspace.spec.ts`、`apps/desktop/e2e/electron-mcp-access.spec.ts` 并补齐新场景 E2E 测试，全量运行 `pnpm test:e2e`。
- **风险**：Windows `titleBarOverlay` 若拖拽区覆盖可点击按钮，会导致设置或菜单按钮无法点击。
  - **缓解**：对顶栏内所有 `button, input, select, textarea, [role="tab"]` 显式声明 `-webkit-app-region: no-drag`，并在真实 Windows Electron 窗口下用 Computer Use 实测点击每个顶栏按钮和拖拽。
- **风险**：保留工作区挂载后，设置页展示期间隐藏的 `TerminalView` 若仍被 `getByRole` 或 `:visible` 选择器误匹配可能影响 E2E。
  - **缓解**：给工作区容器设置原生 `hidden` 属性（`display: none`），隐藏后所有内部元素均不可见，与 `:visible` 语义完全兼容，同时保留 xterm 内存实例；返回工作区时在 `requestAnimationFrame` 触发一次 `fit.fit()` 和 `terminal.focus()`。
