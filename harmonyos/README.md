# 日耗仓 DailyCost Vault · HarmonyOS 鸿蒙手机适配版

基于开源项目 [BunnyChen-DailyCost](https://github.com/Lizhenghe-Chen/BunnyChen-DailyCost) 的 HarmonyOS（API 26 / 兼容 5.0+）原生手机适配工程，针对华为 Pura 70 等直屏机型做了开箱即用适配。

## 已适配的鸿蒙手机能力
- **纯本地离线运行**：通过 `@kit.ArkWeb` 虚拟 HTTPS 本地托管（`https://dailycost.local/`）加载原版构建产物，所有数据保存在手机本地。
- **原版账单导入桥接**：接入 `CoreFileKit DocumentViewPicker`，支持在鸿蒙手机上直接导入京东 / 淘宝 / Steam / 微信 / 支付宝账单文件。
- **原生文件导出保存**：通过 `harmony_bridge.js` 拦截网页 Blob/Data 导出并唤起鸿蒙系统文件保存器。
- **屏幕安全区与返回手势**：自动避让顶部状态栏挖孔区与底部手势指示条，支持侧滑返回网页上一页。

## 本地同步上游前端更新
当上游 `BunnyChen-Item-Bookkeeping` 有新功能更新时，先构建前端再同步产物到 `harmonyos/entry/src/main/resources/rawfile/dailycost/`：
```bash
cd BunnyChen-Item-Bookkeeping
npm install
npm run build
```
然后用 **DevEco Studio** 打开 `harmonyos/` 目录，在 `File > Project Structure > Signing Configs` 勾选自动签名，连接鸿蒙真机点击运行即可。
