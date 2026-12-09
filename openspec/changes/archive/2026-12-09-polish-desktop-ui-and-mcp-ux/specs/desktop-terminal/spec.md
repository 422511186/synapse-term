## MODIFIED Requirements

### Requirement: Basic Terminal Interaction
桌面终端 MUST 支持人工输入、复制、粘贴、滚动、搜索、字号缩放、可点击 Web 链接和随窗口变化调整终端尺寸。终端搜索 MUST 通过 `Ctrl/Cmd+F` 或显式触发打开，MUST NOT 仅因鼠标悬停终端区自动弹出；搜索 MUST 仅作用于当前活动 Session，支持上下翻、匹配计数、清空与 `Escape` 关闭并归还焦点。终端实例 MUST NOT 因父组件重渲染、初始输出数组引用变化或切到设置页而销毁重建；新建、切标签或返回工作区后 MUST 自动聚焦活动终端。

#### Scenario: Resize terminal
- **WHEN** 终端可视区域尺寸发生变化
- **THEN** 系统更新 xterm 渲染尺寸并向对应 PTY 发送新的行列数

#### Scenario: Search scrollback
- **WHEN** 用户在当前终端中搜索文本
- **THEN** 系统在可用滚动区中定位匹配结果且不向 PTY 写入内容

#### Scenario: Reopen an inactive terminal tab
- **WHEN** 用户选择此前未在 Renderer 中挂载的活动 Session 标签
- **THEN** 系统 MUST 重新订阅该 Session 的实时输出并仅显示该 Session 的有序终端输出

#### Scenario: Terminal survives re-render and settings round-trip
- **WHEN** 活动 Session 已输出终端内容，用户打开会话操作菜单或进入 Settings Workspace 后再返回工作区
- **THEN** 原终端实例与屏幕缓冲 MUST 保持挂载且不被销毁清空，返回后自动恢复输入焦点

#### Scenario: Explicit active-tab search
- **WHEN** 用户在活动终端按下 `Ctrl+F`（或 `Cmd+F`）并输入关键词
- **THEN** 搜索栏 MUST 仅在当前活动 Session 中查找匹配项，支持 `Enter` / `Shift+Enter` 切换结果并在按下 `Escape` 后关闭搜索栏并将焦点归还终端

#### Scenario: Zoom terminal font size
- **WHEN** 用户在工作区使用 `Ctrl+=`、`Ctrl+-` 或 `Ctrl+0`（macOS 为 `Cmd`）
- **THEN** 终端字体大小 MUST 在安全范围内放大、缩小或重置为默认大小并重新适配终端尺寸

#### Scenario: Open http/https link from terminal
- **WHEN** 终端输出包含 `http://` 或 `https://` 链接且用户点击该链接
- **THEN** 系统 MUST 通过受限外链边界在系统浏览器打开该链接，不得在应用内导航离开终端页面

### Requirement: Terminal Failure States
桌面端 MUST 明确展示 Session 创建失败、PTY 退出、输出中断和会话中断状态。当当前活动 Session 处于 `exited`、`interrupted` 或 `failed` 终态时，终端区 MUST 显示内联状态提示条，并提供「重新启动」与「关闭」操作；「全部会话」列表 MUST 允许切换到非运行中的 Session 以查看其最后输出或错误信息。

#### Scenario: PTY exits unexpectedly
- **WHEN** 某个 Session 的 PTY 进程退出
- **THEN** UI MUST 将 Session 标记为 `exited` 或 `interrupted`，不得显示为仍连接，并在终端区展示退出状态提示条与重新启动/关闭入口

#### Scenario: Inspect an exited or failed session from all sessions list
- **WHEN** 用户打开「全部会话」并点击一个处于 `failed` 或 `exited` 状态的 Session
- **THEN** 工作区 MUST 切换到该 Session 以展示其最后输出与状态提示条

## ADDED Requirements

### Requirement: Workspace Overlays, Narrow Layout, and Keyboard Ergonomics
切换视图或打开模态框时 MUST 关闭「全部会话」弹层与右键菜单；模态框 MUST 始终渲染在顶栏与弹层之上；「全部会话」弹层 MUST 使用不透明语义表面。标签栏溢出时 MUST 隐藏系统原生横向滚动条并在 360–420px 窄窗保持可读。新建 Session 弹窗 MUST 支持表单回车、`Escape` 关闭、下拉箭头与「创建会话」按钮；右键菜单 MUST 禁用无目标范围关闭项。工作区 MUST 支持高频快捷键；Windows 窗口 MUST 使用 `titleBarOverlay` 融合单顶栏并同步主题配色。

#### Scenario: Opening modal closes popover and stays on top
- **WHEN** 「全部会话」弹层已展开，用户点击新建终端会话或进入设置
- **THEN** 「全部会话」弹层 MUST 立即关闭，且新建终端弹窗完整显示在最顶层无遮挡

#### Scenario: Context menu disables empty close ranges
- **WHEN** 活动标签位于最左端或最右端，用户打开其会话操作菜单
- **THEN** 无目标的「关闭左侧所有」或「关闭右侧所有」菜单项 MUST 处于禁用状态

#### Scenario: Keyboard creation in NewSessionModal
- **WHEN** 用户打开新建终端会话弹窗并在名称输入框按回车键
- **THEN** 表单 MUST 直接提交创建 Session，按下 `Escape` MUST 关闭弹窗

#### Scenario: Windows single integrated title bar
- **WHEN** 应用在 Windows 平台运行并切换浅色/深色主题
- **THEN** 窗口控制区 MUST 融合在应用顶栏右侧不产生双标题栏，且覆盖层配色与当前主题一致
