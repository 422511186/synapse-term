## MODIFIED Requirements

### Requirement: Blocking Approval Card for High-Risk Calls
managed 模式下需要人工裁决的调用 MUST 同步阻塞等待：Main 持 FIFO 审批队列串行向 Renderer 推送模态卡片并抢注意力，每张卡片自展示起 60 秒超时（返回 `APPROVAL_TIMEOUT`），拒绝返回 `APPROVAL_DENIED`。卡片 MUST 展示命令全文、目标 Session Alias 与 `sessionId`、风险理由、实时倒计时与后续排队数，自动接管焦点，并在命令实际溢出时提示滚动，提供允许一次／本会话内放行该命令／拒绝。窗口不在前台或无打开窗口时 Main MUST 尝试发系统通知，且窗口重连后 MUST 能经受限 preload API 拉取挂起卡片。卡片颜色对比度 MUST 符合当前 scheme（正文 >= 4.5:1，控件边界 >= 3:1）。

#### Scenario: User approves once
- **WHEN** 用户在卡片上点击“允许一次”
- **THEN** 该次调用继续执行并返回结果，同类后续调用仍弹卡

#### Scenario: Timeout denies
- **WHEN** 卡片展示超过 60 秒无任何用户操作
- **THEN** 对应调用返回以 `APPROVAL_TIMEOUT` 开头的错误，队列推进到下一张卡片

#### Scenario: User denies
- **WHEN** 用户在卡片上点击“拒绝”
- **THEN** 对应调用返回以 `APPROVAL_DENIED` 开头的错误，不执行命令

#### Scenario: Approval card shows alias, countdown, and queue context
- **WHEN** 外部客户端触发高危调用进入审批卡片，且队列中存在等待中的审批请求
- **THEN** 审批卡片 MUST 同时显示目标 Session 的可读 Alias 与 `sessionId`、实时递减的剩余秒数以及后续排队数量，并自动获得焦点

#### Scenario: Background approval triggers desktop notification and reconnect sync
- **WHEN** 应用窗口不在前台或窗口重新打开时存在挂起的审批请求
- **THEN** Main MUST 发送桌面通知提示用户前往裁决，且新挂载的 Renderer MUST 能通过受限 preload API 恢复展示当前挂起审批卡片

#### Scenario: Approval card remains readable in light scheme
- **WHEN** 当前有效 scheme 为 `light` 且 managed 模式下出现需要人工裁决的高危或未分类外部调用
- **THEN** 用户 MUST 能清楚阅读命令全文、风险理由和三个动作，且命令区域不得被半透明背景或低对比度状态色干扰

### Requirement: Local Execution Visibility
结构化事务和交互事务从其启动写入被接受到完成、打断或不确定终态期间，必须沿用现有外部执行可见性标记；状态展示可标注交互事务和内部 finish 等待，但不得阻止本地用户输入。外部执行状态横幅 MUST 提供直接「中断」操作，允许用户一键向当前 Session 的 PTY 发送中断信号（`Ctrl+C`）。用户输入仍会使活动交互事务进入 `unknown`，并撤销其授权和租约。

#### Scenario: Badge shows during external execution
- **WHEN** 外部调用 `synapse_execute` 开始一个事务
- **THEN** 会话标签出现徽标、面板出现状态栏，悬停或详情查看可见命令全文与来源客户端标识

#### Scenario: User interrupts from external execution banner
- **WHEN** 外部事务执行期间用户点击外部执行状态横幅上的「中断」按钮
- **THEN** 系统 MUST 向当前 Session 的 PTY 写入中断字符（`\x03`）

#### Scenario: Local typing stays available
- **WHEN** 外部事务执行期间用户聚焦该终端并键入内容
- **THEN** 键入正常进入 PTY，不被标记或审批拦截

#### Scenario: Long command does not obscure terminal output
- **WHEN** 外部执行中的命令长度超过状态栏可用宽度
- **THEN** 状态栏 MUST 截断或折叠命令摘要并保留可访问的完整命令，Terminal Session 的输出内容 MUST 仍可阅读
