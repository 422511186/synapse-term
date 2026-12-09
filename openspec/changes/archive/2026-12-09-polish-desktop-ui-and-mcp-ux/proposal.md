# Proposal

## Why

基于源码静态审查、浏览器 Mock 与真实 Windows Electron 实机验证，当前桌面终端在高频使用与 MCP 协同场景下存在多处稳定性、布局破损与易用性短板：终端会因 `initialEvents` 引用变动或切换设置页而被销毁重建、新建或切 Tab 后不自动聚焦、`ShareDialog` 在最小高度（600px）下主按钮被裁切、`AllSessionsPopover` 存在层叠遮挡与透字、Tab 溢出露出原生滚动条且在窄窗下截断、深色模式 ANSI `0黑` 隐身，同时后台触发审批卡片易因 Windows 前台锁导致静默超时，日常搜索、退出态善后与快捷键也不完整。现在通过一次收敛的 UI/UX 专项变更将 P0–P3 已验证问题一次性闭环，并保持本地单用户与传输无关 PTY 等全部架构硬边界不变。

## What Changes

- **P0 终端稳定性与布局止血**：
  - 消除 `TerminalView` 因 `initialEvents` 引用变化导致的意外销毁重建，并在切换到 Settings Workspace 时保持工作区 DOM 挂载（隐藏而非卸载），保留真实 PTY 屏幕缓冲与滚动位置。
  - 新建 Session、切换 Tab、关闭弹窗及返回工作区时自动调用活动终端 `terminal.focus()`。
  - 修复 `ShareDialog` 高度约束：正文区内部滚动、底部复制操作栏固定可见，保证在 `minHeight: 600` 视口下按钮不被裁切。
  - 修复 `AllSessionsPopover` 与菜单交互：切换设置或打开任意弹窗时自动关闭弹层与右键菜单；修正弹窗 `z-index` 确保模态框始终位于顶栏与弹层之上；修复浅色模式弹层半透明透字。
  - 隐藏 Tab 栏原生横向滚动条，优化空态占位边框与 360–420px 窄窗下的 Tab 排版避免裁切。
  - 调整深色模式默认 ANSI `black`（0 号色）明度，使其在 `#000000` 终端背景及「终端预览」色块中清晰可见。
- **P1 MCP 人机协同闭环**：
  - Electron Main 推送 `mcp:approval` 时，若窗口未聚焦、最小化或（macOS）无打开窗口，触发本机桌面通知（点击后拉起或恢复窗口），并通过受限 preload API 提供挂起审批查询（`mcp:get-pending-approval`）供窗口挂载/重连时同步当前待审批卡片。
  - `ApprovalQueue` 在 `VisibleApprovalRequest` 中暴露到期时间戳（`expiresAt`）与后续排队数（`pendingCount`）；`ApprovalCard` 展示目标 `Session Alias` + `sessionId`、实时倒计时、排队数、动态溢出提示，并在打开时自动接管焦点。
  - 在工作区 Tab 与 `AllSessionsPopover` 上展示 Sharing 状态标识，在会话右键菜单与 `ShareDialog` 中支持直接取消 Sharing；`ShareDialog` 在内嵌 MCP Server 未运行时改为警告图标并提供直达「设置 → MCP 服务」入口。
  - `ExternalExecutionStatus` 外部执行横幅增加「中断」按钮，点击后向当前 Session 发送 PTY 中断（`Ctrl+C`）。
- **P2 终端日常手感补齐**：
  - 终端搜索改为仅通过 `Ctrl/Cmd+F` 或显式触发呼出（取消 hover 自动弹出遮挡终端），仅作用于当前活动 Tab，支持 `Enter` / `Shift+Enter` 上下翻、匹配计数、清空与 `Escape` 关闭并归还终端焦点。
  - Session 进入 `exited` / `interrupted` / `failed` 终态时，在终端区顶部展示内联状态提示条（含「重新启动」与「关闭」操作），并允许在 `AllSessionsPopover` 中切换查看已退出 Session 的最后输出。
  - 补齐高频快捷键（`Ctrl/Cmd+T` 新建、`Ctrl/Cmd+W` 关闭当前、`Ctrl+Tab` / `Ctrl+Shift+Tab` 切 Tab、`Ctrl/Cmd+1..9` 跳 Tab、`Ctrl/Cmd+,` 打开设置、`Ctrl+=` / `Ctrl+-` / `Ctrl+0` 终端字号缩放）；`NewSessionModal` 改为 `<form>` 支持回车提交与 `Escape` 关闭（`ShareDialog` 同步支持 `Escape` 关闭），补齐 `<select>` 下拉箭头并将按钮文案对齐 `CONTEXT.md`（避免 `_Avoid_` 词“连接”）。
  - 会话右键菜单按目标 Tab 索引禁用无目标的「关闭左侧所有」/「关闭右侧所有」。
  - 基于 xterm 原生 `registerLinkProvider` 支持终端内 `http/https` 链接点击打开（沿现有 `setWindowOpenHandler` 安全边界，不新增第三方依赖）。
- **P3 平台质感与包体瘦身**：
  - Windows 平台采用 `titleBarStyle: 'hidden'` + `titleBarOverlay` 合并系统标题栏与应用顶栏，动态跟随主题切换 `titleBarOverlay` 配色并保留窗口控制区宽度与拖拽区；同时为窗口提供应用图标。
  - 设置页细节打磨：有可用更新时在左侧「通用」导航项透传提示点；统一 Switch 开关视觉；未启用自定义配色时核心配色输入框显示当前有效 scheme 色值；16 色终端文字编辑器改为双列布局；移除审批模式卡片上冗余的双重选中图标；突出「下载更新」主按钮样式并统一发布说明折叠图标；修复设置页加载态背景断层与侧栏高度。
  - 移除 `renderer-main.tsx` 中与 `styles.css` 重复导入的 `prototype-fonts.css` / `prototype-tailwind.css`，消除渲染端 CSS 重复打包（约减半至 ~440 KB）。
  - 核实 `screenReaderMode: true` 为 Playwright E2E（`.xterm-accessibility-tree`）及桌面无障碍树所依赖，明确保留并记录在设计说明中。

## Capabilities

### New Capabilities

### Modified Capabilities

- `desktop-terminal`: 增强终端实例生命周期稳定性（不因 `initialEvents` 或切换设置页卸载重建）、自动聚焦、显式搜索、退出态内联提示与重启、快捷键与缩放、终端链接打开、Windows 单顶栏融合、`NewSessionModal` 键盘流与术语修正、`AllSessionsPopover` 层级与不透明表面、Tab 溢出与窄窗排版以及右键菜单范围禁用。
- `mcp-access`: 审批卡片增加 Session Alias、倒计时、排队数、焦点接管与真实溢出提示；后台审批增加系统通知与窗口重连拉取当前挂起审批；外部执行横幅增加中断按钮。
- `mcp-session-sharing`: 工作区 Tab 与全部会话展示 Sharing 标识，支持在右键菜单与 `ShareDialog` 中就地取消 Sharing；`ShareDialog` 适配 600px 视口固定底部操作栏并在 MCP 未运行时提供直达设置入口。
- `theme-customization`: 深色模式 ANSI `black` 保持可读对比度；未启用自定义配色时核心配色展示当前有效 scheme 默认色值；16 色编辑器采用双列网格。
- `settings-workspace`: 左侧「通用」导航同步更新提示点；统一开关与审批模式选中态视觉；突出「下载更新」主按钮与统一折叠图标；消除加载态背景断层、优化侧栏高度并去除重复 CSS 导入。

## Impact

- **受影响 package 与模块**：
  - `packages/mcp-runtime`：`ApprovalQueue`（`VisibleApprovalRequest` 增加可选 `expiresAt`、`pendingCount`；`McpController` 暴露 `getPendingApproval()`）。
  - `apps/desktop/src/shared`：`DESKTOP_IPC_REQUEST_CHANNELS` 新增 `mcp:get-pending-approval`、`DesktopApi.mcp` 新增 `getPendingApproval()`。
  - `apps/desktop/src/preload`：`preload-api.ts` 映射 `mcp:get-pending-approval`。
  - `apps/desktop/src/main`：`electron-window.ts`（Windows `titleBarOverlay` 与图标配置）、`electron-main.ts`（`setTitleBarOverlay` 主题同步、审批系统通知、`mcp:get-pending-approval` IPC）。
  - `apps/desktop/src/renderer`：`app.tsx`、`renderer-main.tsx`、`styles.css`、`terminal/terminal-view.tsx`、`sessions/*`、`mcp/*`、`settings/*`、`theme/*`、`mock-api.ts`。
- **测试与规格同步**：
  - 现有 `apps/desktop/e2e/workspace.spec.ts`、`session-tabs.spec.ts`、`mcp-access.spec.ts`、`electron-mcp-access.spec.ts` 中涉及 `创建并连接` 文案或搜索交互的断言同步更新并补齐新增行为测试。
  - `CONTEXT.md` 与生效 ADR 无冲突（不新增跨重启持久化、主机模型或绕过 preload 边界）；`NewSessionModal` 按钮去“连接”反而更严格对齐 `CONTEXT.md`。
- **验证范围**：`openspec validate polish-desktop-ui-and-mcp-ux --strict`、`pnpm verify`、`pnpm test:e2e`、`git diff --check`，以及 `pnpm build` 后在真实 Windows Electron 窗口下完成全链路实机验证。
