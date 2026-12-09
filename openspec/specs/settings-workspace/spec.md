# settings-workspace Specification

## Purpose
规定桌面端设置工作区：独立进入、返回终端工作区，通过分类导航按外观、MCP 服务、通用的顺序组织配置区块。

## Requirements

### Requirement: Dedicated Settings Workspace
桌面端 MUST 提供独立的 Settings Workspace。用户点击 Header 设置按钮时，系统 MUST 进入设置工作区而不是打开混合下拉菜单；设置工作区 MUST 保留 `Synapse Term` 品牌、返回 Terminal Session 工作区的入口和真实配置区块。分类 MUST 按“外观、MCP 服务、通用”排列，首次打开 MUST 默认选择外观；宽窗口使用左侧分类导航，窄窗口使用顶部分类导航。当存在可用或待安装应用更新时，左侧「通用」导航项 MUST 同步展示视觉提示点（且不改变导航项无障碍文本）。设置工作区在加载状态与正常状态下 MUST 保持统一背景表面无视觉断层，并合理约束侧栏高度。渲染端样式导入 MUST 避免重复打包基础字体与工具样式。

#### Scenario: Open the Settings Workspace
- **WHEN** 用户点击 Header 的“设置”按钮
- **THEN** 系统 MUST 进入 Settings Workspace，显示按“外观、MCP 服务、通用”排列的分类导航与当前分类的真实配置内容，不显示旧的设置下拉菜单

#### Scenario: Update dot propagates to General navigation item
- **WHEN** 应用检测到可用或已就绪的更新候选且用户进入 Settings Workspace
- **THEN** 左侧「通用」导航项 MUST 显示更新提示点且其无障碍文本仍保持为「通用」

#### Scenario: Order general settings by routine use
- **WHEN** 用户选择通用分类
- **THEN** 系统 MUST 先显示软件更新，再显示完成探针回显可见性设置，并在有可下载更新时突出「下载更新」主按钮；更新仍需明确安装确认，诊断设置仍只影响本地 UI 输出

#### Scenario: Recover from settings load failure
- **WHEN** 设置读取失败
- **THEN** 系统 MUST 显示失败状态与重试入口，不得无限显示加载状态

### Requirement: MCP Service Configuration Section
设置工作区 MUST 提供“MCP 服务”配置区块，包含：启用/禁用开关（默认关闭，附运行状态）；连接串复制（仅启用后可用）；审批模式三选一（只读／托管／完全权限），其中完全权限选项 MUST 附高风险提示文案；Token 管理（生成、吊销、显示/隐藏、复制）；已共享会话列表（会话名与共享时间），每项 MUST 提供单独取消共享动作。所有操作 MUST 经受限 preload API 交由 Main 处理，Renderer MUST NOT 直接访问设置文件或 HTTP 端点。

#### Scenario: Toggle MCP endpoint
- **WHEN** 用户打开启用开关
- **THEN** 运行状态变为运行中，连接串区域可复制；关闭开关后端点停止且状态回到已停用

#### Scenario: Review and revoke a shared session
- **WHEN** 用户查看已共享会话列表并点击某项的取消共享
- **THEN** 该会话从列表移除，其外部调用随后收到 `SESSION_EXPIRED`

#### Scenario: Choose full permission mode
- **WHEN** 用户选择完全权限模式
- **THEN** 界面展示高风险提示文案后保存该选择，且该选择被显式记录为用户操作

### Requirement: Return to Terminal Workspace
Settings Workspace MUST 提供明确的“返回工作区”操作；返回后 MUST 恢复 Terminal Session 工作区的 Header、终端和活动 Session 状态，不得创建新的 Session。当前应用运行期间再次打开设置 MUST 保留上次选择的分类，此导航状态不构成 Session 持久化。

#### Scenario: Return from settings
- **WHEN** 用户点击 Settings Workspace 的“返回工作区”
- **THEN** 系统 MUST 返回 Terminal Session 工作区，并保留进入设置前的活动 Session

### Requirement: Settings Readability Across Schemes
设置工作区的正文、说明、标签、按钮、输入控件、风险提示、选中态和禁用态 MUST 使用与当前有效 scheme 匹配的语义颜色。正常文字与其背景对比度 MUST 至少为 4.5:1，非文字控件边界与焦点指示 MUST 至少为 3:1；状态不能只依赖颜色表达，选中、聚焦、危险和禁用状态还 MUST 具有边框、图标、文字或明度差异。

#### Scenario: Light settings remain readable
- **WHEN** 用户在有效 scheme 为 `light` 时打开设置工作区并查看通用、外观或 MCP 服务区块
- **THEN** 主要文字、辅助说明、模式选项、Token 控件、警告和操作按钮 MUST 清晰可读，不得使用仅适用于深色背景的浅色文字

#### Scenario: Settings states are distinguishable
- **WHEN** 用户在设置工作区中悬停、聚焦、选中、禁用或触发危险操作
- **THEN** 对应控件 MUST 以符合当前 scheme 的边框、背景、图标或文字变化清晰表达状态，并保留可见焦点指示

#### Scenario: Settings remain usable at narrow width
- **WHEN** 设置工作区宽度不足以并排展示导航、卡片或操作按钮
- **THEN** 内容 MUST 按既定响应式布局换行或堆叠，文字、按钮和输入控件不得相互覆盖、被裁切或溢出视口
