<p align="center">
  <img src="docs/assets/logo.png" alt="DailyCost HarmonyOS" width="96" />
</p>

<h1 align="center">日耗仓 · DailyCost HarmonyOS</h1>

<p align="center">
  <b>基于 DailyCost Vault 的 HarmonyOS 手机端深度适配版 · 票根记账 · 多端 WebDAV 同步</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/HarmonyOS-API%2026%20%7C%205.0%2B-0A59F7?style=flat-square" alt="HarmonyOS" />
  <img src="https://img.shields.io/badge/version-v1.0.0--dc1.1.5-2563EB?style=flat-square" alt="Version" />
  <img src="https://img.shields.io/badge/storage-Local--First%20%2B%20WebDAV-16A34A?style=flat-square" alt="Local First + WebDAV" />
  <img src="https://img.shields.io/badge/license-AGPL--3.0-blue?style=flat-square" alt="AGPL-3.0" />
</p>

<p align="center">
  <a href="https://github.com/ymy2078069948/DailyCost-HarmonyOS/releases"><b>📦 Releases</b></a> ·
  <a href="CHANGELOG.md"><b>📝 更新日志</b></a> ·
  <a href="harmonyos/README.md"><b>📱 鸿蒙工程说明</b></a> ·
  <a href="https://github.com/Lizhenghe-Chen/BunnyChen-DailyCost"><b>🙏 上游原项目</b></a>
</p>

---

## 📱 项目简介

**DailyCost HarmonyOS** 是基于开源项目 [BunnyChen-DailyCost (DailyCost Vault)](https://github.com/Lizhenghe-Chen/BunnyChen-DailyCost) 打造的 **HarmonyOS 手机端本地优先记账与消费分析应用**（针对华为 Pura 70 等直屏机型深度打磨），现独立维护于个人仓库。

- **零广告、纯本地离线优先**：账单、账户与配置全部保存在设备本地，无账号绑定、无服务端依赖。
- **支持 WebDAV 多端双向同步**：内建鸿蒙原生免 CORS 代理，支持坚果云 / Alist / Nextcloud 无损合并同步。
- **保留多平台账单导入能力**：支持一键导入京东 / 淘宝 / Steam / 微信 / 支付宝账单，搭配 `dailycost-exporter-extension` 浏览器插件使用。

---

## ✨ 四大核心页面与特性

### 1. 📅 日历（默认主页）
- 深灰渐变顶栏 + **7 列图标贴纸月历**，每日消费以贴纸图标直观呈现，今日高亮红条标记。
- **双联透明镂空票根卡片** + 复古圆形「已扣 / 待扣」印章，点击日历日期原地平滑筛选当日账单。
- 内置单手计算器记账弹窗（支持 `+` / `-` 算式、支出/收入/转账、已扣/待扣状态、手势下拉关闭）。

### 2. 🎫 概览
- **大张力分散扇形票根轮播**（自然延伸至左右屏幕外）+ **可实时拖动时间刻度尺**双向 120fps 跟手联动，跨卡触发线性马达轻震。
- 本月已扣 / 待扣条纹进度条。
- **彩色银行卡与钱包账户管理**：支持新建账户、编辑名称 / 余额（或信用待还）/ 账户类型 / 图标 / 7 套卡片渐变配色、删除账户与一键记账。

### 3. 📊 分析
- **与账单数据实时同步**：日历/概览中的每一笔新增、编辑、删除或账户改名都会立即同步至分析页。
- 涵盖总消费 KPI、月度消费趋势、分类占比饼图、各账户/平台占比对比与月度明细下钻（点击下钻条目可直接编辑对应票根）。

### 4. ⚙️ 设置
- 统一为柔雾灰白卡片视觉基准（支持浅色 / 深色 / 跟随系统）。
- **云端同步与本地备份合一**：WebDAV 配置与双向同步、本地 JSON 备份导入导出、京东/淘宝/Steam/微信/支付宝账单导入集中在同一处管理。

### 5. ⚡ 鸿蒙原生图形与交互体验
- **ArkWeb 异步 GPU 合成**：开启 `RenderMode.ASYNC_RENDER` 与原生回弹阻尼，搭配 `@kit.ArkUI` `curves.interpolatingSpring` 启动过渡。
- **原生线性马达微震**：接入 `@kit.SensorServiceKit` `vibrator`，在切 Tab、拨动刻度尺、打开弹窗与保存记账时提供细腻触感。
- **底部悬浮毛玻璃导航栏**：带弹簧滑块跟随动画，向下滚动自动收起、向上滚动与切页自动弹回。

---

## 🏷️ 版本号规范（双版本标识）

本项目采用 **`v<鸿蒙版版本>-dc<原版基线版本>`** 双版本格式，同时体现个人迭代与上游基线：

| 字段 | 当前值 | 说明 |
| --- | --- | --- |
| Git Tag | `v1.0.0-dc1.1.5` | 鸿蒙适配版 `v1.0.0`，基于 DailyCost Vault `v1.1.5` |
| `harmonyos/AppScope/app.json5` | `1.0.0-dc1.1.5` (`versionCode: 1000000`) | 鸿蒙安装包版本信息 |
| 应用内「设置 → 关于」 | `V1.0.0 (基于原版 v1.1.5)` | 界面直观展示双版本 |
| 检查更新源 | `ymy2078069948/DailyCost-HarmonyOS` | 独立跟随本仓库 Releases 更新 |

---

## 📂 目录结构

```text
DailyCost-HarmonyOS/
├── BunnyChen-Item-Bookkeeping/   # 前端核心源码（Vite + TypeScript + Chart.js）
│   └── src/
│       ├── ui-ledger.ts          # 票根日历、宽扇形概览、银行卡编辑、计算器弹窗
│       ├── ui-webdav.ts          # WebDAV 多端双向无损同步
│       ├── ui-analytics.ts       # 与账单实时同步的消费分析页
│       └── ...
├── harmonyos/                    # HarmonyOS 7.0 (API 26) DevEco Studio 原生工程
│   ├── AppScope/app.json5        # 应用元信息与双版本号
│   └── entry/src/main/
│       ├── ets/pages/Index.ets   # ArkWeb 虚拟宿主、原生文件/WebDAV/微震桥接
│       └── resources/rawfile/    # 打包同步后的内置前端资源
├── dailycost-exporter-extension/ # Edge / Chrome 电商账单导出扩展
├── CHANGELOG.md                  # 版本更新日志
└── LICENSE                       # GNU AGPL v3.0
```

---

## 🛠️ 本地构建与真机运行

### 1. 构建前端资源
```powershell
cd BunnyChen-Item-Bookkeeping
npm install
npm run build
```
构建产物位于 `BunnyChen-Item-Bookkeeping/dist/`，同步至 `harmonyos/entry/src/main/resources/rawfile/dailycost/`（保留 `harmony_bridge.js` 注入）。

### 2. 使用 DevEco Studio 运行到鸿蒙真机
1. 用 **DevEco Studio** 打开本仓库下的 `harmonyos/` 目录。
2. 在 `File > Project Structure > Signing Configs` 中登录华为开发者账号并勾选 **Automatically generate signature**（本地签名目录 `harmonyos/.sign/` 已被 `.gitignore` 排除，不会提交到仓库）。
3. 数据线连接华为手机（开启开发者模式与 USB 调试），点击顶部 **Run (`entry`)** 即可安装运行。

### 3. 安装 Edge 浏览器导出插件（可选）
1. 在 Edge 地址栏打开 `edge://extensions/` 并开启左侧「开发人员模式」。
2. 点击「加载解压缩的扩展」，选择本仓库中的 `dailycost-exporter-extension/` 目录即可。

---

## 🙏 致谢与开源协议

- 感谢上游原作者与开源项目 [Lizhenghe-Chen/BunnyChen-DailyCost](https://github.com/Lizhenghe-Chen/BunnyChen-DailyCost) 提供的优秀底座与账单解析能力。
- 本项目继续遵循 **[GNU Affero General Public License v3.0 (AGPL-3.0)](LICENSE)** 开源协议发布。
