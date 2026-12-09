## MODIFIED Requirements

### Requirement: Terminal Text Palette
桌面端 MUST 为浅色与深色主题分别提供一套适配的终端文字 ANSI 色板（含前景、背景与 16 个 ANSI 颜色）；主题模式或有效 scheme 变化时，终端表面 MUST 切换为对应 scheme 的色板。深色主题下的 ANSI 0 号色（`black`）MUST 与默认终端背景（`#000000`）保持可辨识对比，不得与背景同色隐身。外观设置中未启用自定义配色时，核心配色展示输入框 MUST 反映当前有效 scheme 的内置色值；16 色终端文字编辑器在宽屏下 MUST 以双列分组网格排列以减少滚动并便于对照标准色与亮色。

#### Scenario: Terminal text follows scheme
- **WHEN** 用户把主题模式从浅色切换为深色
- **THEN** 终端表面的文字与 ANSI 颜色 MUST 切换为深色内置色板，且 ANSI 0 号色（`black`）在 `#000000` 背景上可见

#### Scenario: Disabled core colors reflect active scheme
- **WHEN** 用户切换到浅色主题且未启用自定义核心配色
- **THEN** 外观设置中的背景、前景、强调色只读展示值 MUST 反映浅色 scheme 的默认色值而非深色默认值
