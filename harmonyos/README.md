# 日耗仓 DailyCost HarmonyOS · 原生外壳工程

本目录为 [ymy2078069948/DailyCost-HarmonyOS](https://github.com/ymy2078069948/DailyCost-HarmonyOS) 的 HarmonyOS（API 26 / 兼容 5.0+）DevEco Studio 原生工程，基于开源项目 [BunnyChen-DailyCost](https://github.com/Lizhenghe-Chen/BunnyChen-DailyCost) 进行手机端深度重构与适配。

## 原生能力清单
- **虚拟 HTTPS 本地托管**：通过 `@kit.ArkWeb` 拦截 `https://dailycost.local/` 加载 `rawfile/dailycost/`，纯离线运行并完整保留 `localStorage` 数据。
- **异步 GPU 合成与弹簧入场**：开启 `RenderMode.ASYNC_RENDER`、`OverScrollMode.ALWAYS` 及 `@kit.ArkUI` `curves.interpolatingSpring` 启动过渡动画。
- **原生文件导入导出**：接入 `CoreFileKit DocumentViewPicker`，支持导入京东 / 淘宝 / Steam / 微信 / 支付宝账单与系统对话框保存备份。
- **免 CORS WebDAV 代理**：通过 `@kit.NetworkKit` (`http.createHttp()`) 桥接 `harmonyBridge.webDavRequest`，解决 WebView 跨域限制，支持坚果云 / Alist / Nextcloud 双向同步。
- **线性马达微震反馈**：通过 `@kit.SensorServiceKit` (`vibrator`) 桥接 `harmonyBridge.haptic`，配合应用内物理弹簧动效提供细腻触感。
- **安全区与返回手势**：自动避让状态栏挖孔与底部指示条，支持系统侧滑返回网页上一页。

## 本地同步与真机运行
1. 在上级 `BunnyChen-Item-Bookkeeping/` 目录执行 `npm run build`，将最新产物同步至 `entry/src/main/resources/rawfile/dailycost/`。
2. 用 **DevEco Studio** 打开本目录（`harmonyos/`）。
3. 在 `File > Project Structure > Signing Configs` 勾选自动签名（`.sign/` 已加入 `.gitignore`，不会泄露证书）。
4. 连接鸿蒙真机点击运行即可。
