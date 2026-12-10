# 更新日志 (Changelog)

本项目基于 [BunnyChen-DailyCost (DailyCost Vault)](https://github.com/Lizhenghe-Chen/BunnyChen-DailyCost) 进行 HarmonyOS 手机端深度适配与交互重构，独立维护于个人仓库 [ymy2078069948/DailyCost-HarmonyOS](https://github.com/ymy2078069948/DailyCost-HarmonyOS)。

版本号采用双版本标识：`v<鸿蒙版版本>-dc<原版基线版本>`（例如 `v1.0.0-dc1.1.5` 表示鸿蒙版 `1.0.0`，基于原版 DailyCost Vault `1.1.5`）。

---

## v1.0.0-dc1.1.5 (2026-12-10)

> 基于 DailyCost Vault `v1.1.5` 的 HarmonyOS 7.0 (API 26) / 华为 Pura 70 首版里程碑

### 新增功能
- **鸿蒙原生外壳（`harmonyos/`）**：
  - ArkWeb 虚拟 HTTPS 宿主（`https://dailycost.local/`）加载内置前端资源，完整支持 `localStorage` 与导入导出。
  - 原生 `CoreFileKit` 文件选择器导入京东 / 淘宝 / Steam / 微信 / 支付宝账单，以及系统保存对话框导出备份。
  - 原生 `@kit.NetworkKit` 免 CORS WebDAV 代理，支持坚果云 / Alist / Nextcloud 多端无损双向同步。
  - 全屏沉浸式安全区适配与系统返回键网页历史回退。
- **4-Tab 移动票根记账架构**：
  - **日历（默认主页）**：深灰渐变头 + 7 列图标贴纸月历 + 双联透明镂空票根与复古圆形已扣/待扣印章。
  - **概览（替代原资产页）**：大张力分散扇形票根轮播（延伸至左右屏幕外）+ 可实时拖动时间刻度尺双向联动 + 已扣/待扣进度条 + 可编辑彩色银行卡/钱包账户（支持新建、修改余额/类型/图标/配色、删除）。
  - **分析**：与账单数据实时同步，KPI、月度消费趋势、分类饼图、账户对比及月度下钻全部联动。
  - **设置**：统一为柔雾灰白卡片视觉基准，去除配色方案切换，将 WebDAV 网盘同步与本地备份合并为统一模块。
- **鸿蒙级图形与交互动效**：
  - 开启 ArkWeb `RenderMode.ASYNC_RENDER` 异步 GPU 合成层、原生 `curves.interpolatingSpring` 启动动效与 `@kit.SensorServiceKit` 线性马达微震反馈。
  - 底部悬浮毛玻璃导航栏支持弹簧滑块跟随与向下滚动自动收起、向上滚动弹回。
  - 记账计算器与银行卡编辑底部弹窗支持手势下拉关闭与原地无闪烁更新。
- **版本与更新源**：
  - 应用内「关于」展示双版本号 `V1.0.0 (基于原版 v1.1.5)`，检查更新地址切换至个人仓库 `ymy2078069948/DailyCost-HarmonyOS`。
