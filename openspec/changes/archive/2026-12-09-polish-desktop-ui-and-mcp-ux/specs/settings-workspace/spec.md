## MODIFIED Requirements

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
