# Tasks

## 1. MCP 审批元数据、后台通知与重连同步

- [x] 1.1 在 `packages/mcp-runtime` 的 `ApprovalQueue` 与 `McpController` 中为 `VisibleApprovalRequest` 增加 `expiresAt` 与 `pendingCount` 字段并暴露 `getPendingApproval()`，补齐单测并通过 `pnpm --filter @synapse-term/mcp-runtime test`
- [x] 1.2 扩展 `apps/desktop/src/shared`、`preload-api.ts`、`electron-main.ts` 与 `mock-api.ts` 增加 `mcp:get-pending-approval` 受限 IPC 与后台审批系统桌面通知（点击恢复/创建窗口），通过 `pnpm --filter @synapse-term/desktop typecheck` 与单测验证

## 2. 终端稳定性、自动聚焦、显式搜索、退出态与快捷键

- [x] 2.1 修复 `TerminalView` 的 `initialEvents` 重建缺陷并在切换到 Settings Workspace 时保持工作区挂载；实现新建/切 Tab/关弹窗/返回工作区自动聚焦、字体缩放与原生 `registerLinkProvider` 外链点击，通过对应单测与类型检查
- [x] 2.2 将悬浮搜索改为仅由 `Ctrl/Cmd+F` 或显式触发呼出且仅路由到活动 Tab，支持 `Enter`/`Shift+Enter` 上下翻、匹配计数、清空与 `Escape` 关闭并归还焦点；在退出/失败 Session 终端顶部展示内联状态条（含重启与关闭）并允许在 `AllSessionsPopover` 切换查看，补齐 E2E 断言验证
- [x] 2.3 补齐高频工作区快捷键（`Ctrl/Cmd+T/W/Tab/1..9/,` 及字号缩放）、`NewSessionModal` 表单回车/`Escape`/下拉箭头与文案修正（`创建会话`）、右键菜单禁用无目标范围项，并同步更新受影响 E2E 用例

## 3. Sharing 可见性、审批卡片增强与外部执行中断

- [x] 3.1 升级 `ApprovalCard` 显示目标 `Session Alias` + `sessionId`、实时倒计时、排队数、自动焦点接管与真实溢出滚动提示；为 `ExternalExecutionStatus` 增加「中断」按钮发送 `\x03`，补齐组件/E2E 验证
- [x] 3.2 在 `App` 维护工作区 `sharedSessionIds` 同步状态：在 Tab 与 `AllSessionsPopover` 显示 Sharing 标识，在右键菜单与 `ShareDialog` 支持就地取消 Sharing；修复 `ShareDialog` 600px 视口底部按钮裁切、`Escape` 关闭，以及 MCP 未运行时的警告图标与直达设置入口，补齐 E2E 验证

## 4. 视觉布局止血、Windows 单顶栏、设置页打磨与样式去重

- [x] 4.1 修复 `AllSessionsPopover` 切页/开弹窗自动关闭、模态框 `z-index` 层叠覆盖与浅色模式透字；隐藏 Tab 栏原生横向滚动条、移除空态占位框并优化 360–420px 窄窗 Tab 排版
- [x] 4.2 调整深色模式默认 ANSI `0黑` 可见对比度；未启用自定义配色时核心配色输入框显示当前有效 scheme 默认值；16 色终端文字编辑器改为双列网格，通过主题单测与视觉验证
- [x] 4.3 实现 Windows 平台 `titleBarOverlay` 融合单顶栏、主题配色同步与窗口图标；打磨设置页（左侧「通用」更新提示点、统一 Switch 样式、审批模式去重图标、「下载更新」主按钮与统一折叠图标、修复加载态背景断层与侧栏高度）；移除 `renderer-main.tsx` 重复 CSS 导入使产物去重瘦身

## 5. 整体验证与实机验收

- [x] 5.1 运行 `pnpm dlx @fission-ai/openspec validate polish-desktop-ui-and-mcp-ux --strict`、`pnpm verify`、`pnpm test:e2e` 与 `git diff --check` 全部通过
- [x] 5.2 执行 `pnpm build` 并启动真实 Windows Electron 桌面窗口，使用 Computer Use 实机验证单顶栏、深浅主题、终端聚焦/保活、搜索、退出态、ShareDialog（含 600px 高度）、ApprovalCard 与 ExternalExecutionStatus 中断全链路均正常
