import { common } from '@kit.AbilityKit';
import { webview } from '@kit.ArkWeb';
import { fileIo, picker } from '@kit.CoreFileKit';
import { util } from '@kit.ArkTS';

const VIRTUAL_HOST = 'https://dailycost.local/';

class HarmonyFileExportBridge {
  private contextProvider: () => common.Context;

  constructor(provider: () => common.Context) {
    this.contextProvider = provider;
  }

  /**
   * 接管网页内导出备份 JSON / CSV / 分享长图，拉起鸿蒙系统保存对话框
   */
  saveExportFile(fileName: string, content: string, isBase64: boolean): void {
    const ctx = this.contextProvider();
    const documentPicker = new picker.DocumentViewPicker(ctx);
    const saveOptions = new picker.DocumentSaveOptions();
    saveOptions.newFileNames = [fileName || 'dailycost_export.json'];
    documentPicker.save(saveOptions).then((uris: Array<string>) => {
      if (!uris || uris.length === 0) {
        return;
      }
      try {
        const file = fileIo.openSync(uris[0], fileIo.OpenMode.WRITE_ONLY | fileIo.OpenMode.TRUNC);
        if (isBase64) {
          const helper = new util.Base64Helper();
          const bytes = helper.decodeSync(content);
          fileIo.writeSync(file.fd, bytes.buffer as ArrayBuffer);
        } else {
          fileIo.writeSync(file.fd, content);
        }
        fileIo.closeSync(file.fd);
      } catch (_e) {
        // 忽略写入异常
      }
    }).catch(() => {});
  }
}

/**
 * 日耗仓 DailyCost Vault · 华为 Pura 70 鸿蒙手机原版适配容器
 * 1. 虚拟 HTTPS 离线加载原版日耗仓全部代码（零服务器、数据全保存在设备本地）
 * 2. 原生 CoreFileKit 文件选择器接管京东/淘宝/Steam/微信支付宝账单导入
 * 3. 原生文件保存器接管备份 JSON/CSV/长图导出
 * 4. 精准适配 Pura 70 顶部状态栏安全区与侧滑返回手势
 */
@Entry
@Component
struct Index {
  @StorageLink('safeTopPx') safeTopPx: number = 100;
  @StorageLink('safeBottomPx') safeBottomPx: number = 48;

  private webController: webview.WebviewController = new webview.WebviewController();
  private exportBridge: HarmonyFileExportBridge = new HarmonyFileExportBridge(() => {
    return this.getUIContext().getHostContext() as common.Context;
  });

  private getMimeType(filePath: string): string {
    const lower = filePath.toLowerCase();
    if (lower.endsWith('.html')) return 'text/html';
    if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'application/javascript';
    if (lower.endsWith('.css')) return 'text/css';
    if (lower.endsWith('.json')) return 'application/json';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.ico')) return 'image/x-icon';
    if (lower.endsWith('.woff2')) return 'font/woff2';
    if (lower.endsWith('.woff')) return 'font/woff';
    return 'application/octet-stream';
  }

  private serveRawFile(rawRelativePath: string): WebResourceResponse | null {
    try {
      const ctx = this.getUIContext().getHostContext() as common.Context;
      const content = ctx.resourceManager.getRawFileContentSync(`dailycost/${rawRelativePath}`);
      const response = new WebResourceResponse();
      response.setResponseData(content.buffer as ArrayBuffer);
      response.setResponseEncoding('utf-8');
      response.setResponseMimeType(this.getMimeType(rawRelativePath));
      response.setResponseCode(200);
      response.setReasonMessage('OK');
      return response;
    } catch (_e) {
      return null;
    }
  }

  /**
   * 将用户通过系统文件选择器挑选的 URI 拷贝到应用沙箱 cache 目录，供 WebView <input type="file"> 读取
   */
  private copySelectedUrisToCache(uris: string[]): string[] {
    const ctx = this.getUIContext().getHostContext() as common.Context;
    const cacheDir = ctx.cacheDir;
    const localPaths: string[] = [];

    for (let i = 0; i < uris.length; i++) {
      const uri = uris[i];
      try {
        const srcFile = fileIo.openSync(uri, fileIo.OpenMode.READ_ONLY);
        const rawName = decodeURIComponent(uri.substring(uri.lastIndexOf('/') + 1)) || `import_${Date.now()}_${i}.csv`;
        const safeName = rawName.replace(/[\\/:*?"<>|]/g, '_');
        const dstPath = `${cacheDir}/${Date.now()}_${safeName}`;
        const dstFile = fileIo.openSync(dstPath, fileIo.OpenMode.CREATE | fileIo.OpenMode.WRITE_ONLY | fileIo.OpenMode.TRUNC);
        fileIo.copyFileSync(srcFile.fd, dstFile.fd);
        fileIo.closeSync(srcFile.fd);
        fileIo.closeSync(dstFile.fd);
        localPaths.push(dstPath);
      } catch (_e) {
        // 跳过无法读取的文件
      }
    }
    return localPaths;
  }

  onBackPress(): boolean {
    try {
      if (this.webController.accessBackward()) {
        this.webController.backward();
        return true;
      }
    } catch (_e) {}
    return false;
  }

  build() {
    Column() {
      Web({ src: `${VIRTUAL_HOST}index.html`, controller: this.webController })
        .width('100%')
        .layoutWeight(1)
        .backgroundColor('#F8FAFC')
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .fileAccess(true)
        .databaseAccess(true)
        .mixedMode(MixedMode.Compatible)
        .javaScriptProxy({
          object: this.exportBridge,
          name: 'harmonyBridge',
          methodList: ['saveExportFile'],
          controller: this.webController
        })
        .onInterceptRequest((event) => {
          if (!event) {
            return null;
          }
          const reqUrl = event.request.getRequestUrl();
          if (reqUrl.startsWith(VIRTUAL_HOST)) {
            let rel = reqUrl.substring(VIRTUAL_HOST.length);
            const qIdx = rel.indexOf('?');
            if (qIdx >= 0) {
              rel = rel.substring(0, qIdx);
            }
            const hIdx = rel.indexOf('#');
            if (hIdx >= 0) {
              rel = rel.substring(0, hIdx);
            }
            if (rel.length === 0 || rel === '/') {
              rel = 'index.html';
            }
            return this.serveRawFile(rel);
          }
          return null;
        })
        .onShowFileSelector((event) => {
          if (!event) {
            return false;
          }
          const ctx = this.getUIContext().getHostContext() as common.Context;
          const documentPicker = new picker.DocumentViewPicker(ctx);
          const options = new picker.DocumentSelectOptions();
          options.maxSelectNumber = event.fileSelector.getMode() === FileSelectorMode.FileOpenMultipleMode ? 10 : 1;
          documentPicker.select(options).then((uris: Array<string>) => {
            if (uris && uris.length > 0) {
              const cachedPaths = this.copySelectedUrisToCache(uris);
              event.result.handleFileList(cachedPaths);
            } else {
              event.result.handleFileList([]);
            }
          }).catch(() => {
            event.result.handleFileList([]);
          });
          return true;
        })
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#F8FAFC')
    .padding({
      top: px2vp(this.safeTopPx),
      bottom: px2vp(this.safeBottomPx)
    })
  }
}
