## MODIFIED Requirements

### Requirement: Honest Sharing UI State
Sharing 对话框 MUST 分别展示 Session 是否已 Sharing 与内嵌 MCP Server 是否当前可连接。MCP Server 未启用、Token 缺失或端点未运行时，界面不得显示“服务已配置连接方式”作为确定事实，MUST 使用警告样式提示并直接提供前往「MCP 服务」设置的快捷入口；Sharing 对话框在最小窗口高度（600px）下 MUST 保持正文区可滚动且底部复制与管理操作栏完整可见、不被视口裁切，并支持按下 `Escape` 关闭。工作区会话标签与「全部会话」列表 MUST 对已 Sharing 的 Session 显示明确的共享标识，会话操作菜单与 Sharing 对话框 MUST 提供就地「取消共享」操作；停用 MCP 或 Token 变更导致 Sharing 被清理后，Settings Workspace 与工作区 Sharing 标识 MUST 同步刷新。

#### Scenario: Session is shared while MCP service is stopped
- **WHEN** 用户完成 Sharing，但内嵌 MCP Server 当前未启用或没有有效 Token
- **THEN** 对话框仍可展示 Session 已 Sharing，但以警告状态明确提示 MCP Server 尚未运行并提供直达「MCP 服务」设置的按钮，Share Text 不包含真实 Token

#### Scenario: Share dialog keeps action buttons visible at 600px viewport height
- **WHEN** 窗口高度为 600px 且用户打开 Sharing 对话框
- **THEN** Share Text 预览区内部滚动，底部的「复制共享提示词块」「仅复制裸 ID」与「取消共享」操作 MUST 保持完整可见且可点击

#### Scenario: Workspace tab displays Sharing state and supports in-place unshare
- **WHEN** 用户对某个 Session 执行 Sharing 后返回工作区
- **THEN** 该 Session 标签与「全部会话」列表 MUST 显示共享标识，用户可通过会话操作菜单或 Sharing 对话框直接取消共享并立即清除该标识

#### Scenario: Settings list refreshes after revocation
- **WHEN** 用户在 Settings Workspace 吊销 Token、重新生成 Token 或停用 MCP Server
- **THEN** 页面显示的共享 Session 列表与 Main 当前 registry 一致，不保留已失效的旧 Sharing 条目
