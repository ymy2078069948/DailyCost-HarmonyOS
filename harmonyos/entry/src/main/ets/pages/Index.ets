import { common } from '@kit.AbilityKit';
import { webview } from '@kit.ArkWeb';
import { fileIo, picker } from '@kit.CoreFileKit';
import { http } from '@kit.NetworkKit';
import { util } from '@kit.ArkTS';
import { curves } from '@kit.ArkUI';
import { vibrator } from '@kit.SensorServiceKit';

const VIRTUAL_HOST = 'https://dailycost.local/';

class HarmonyNativeBridge {
  private contextProvider: () => common.Context;
  private webController: webview.WebviewController;

  constructor(provider: () => common.Context, controller: webview.WebviewController) {
    this.contextProvider = provider;
    this.webController = controller;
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

  /**
   * 鸿蒙原生免 CORS WebDAV HTTPS 请求代理（支持坚果云 / Alist / Nextcloud）
   */
  webDavRequest(reqId: string, method: string, url: string, authHeader: string, body: string): void {
    const client = http.createHttp();
    const headers: Record<string, string> = {
      'Authorization': authHeader
    };
    if (body && body.length > 0) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
    }
    let reqMethod = http.RequestMethod.GET;
    if (method === 'PUT') reqMethod = http.RequestMethod.PUT;
    else if (method === 'OPTIONS') reqMethod = http.RequestMethod.OPTIONS;
    else if (method === 'POST') reqMethod = http.RequestMethod.POST;

    client.request(url, {
      method: reqMethod,
      header: headers,
      extraData: method === 'PUT' || method === 'POST' ? body : undefined,
      expectDataType: http.HttpDataType.STRING,
      connectTimeout: 10000,
      readTimeout: 15000
    }).then((res: http.HttpResponse) => {
      const respBody = typeof res.result === 'string' ? res.result : '';
      this.emitWebDavCallback(reqId, res.responseCode, respBody, '');
    }).catch((err: Error) => {
      this.emitWebDavCallback(reqId, 0, '', err.message || '网络请求失败');
    }).finally(() => {
      client.destroy();
    });
  }

  private emitWebDavCallback(reqId: string, status: number, body: string, error: string): void {
    const js = `window.__onHarmonyWebDavResult && window.__onHarmonyWebDavResult(${JSON.stringify(reqId)}, ${status}, ${JSON.stringify(body)}, ${JSON.stringify(error)})`;
    this.webController.runJavaScript(js).catch(() => {});
  }

  /**
   * 鸿蒙原生线性马达微震反馈（与前端物理弹簧动画同步）
   */
  haptic(kind: string): void {
    try {
      const effectId = kind === 'confirm' ? 'haptic.effect.sharp' : 'haptic.effect.soft';
      vibrator.startVibration(
        { type: 'preset', effectId: effectId, count: 1 },
        { usage: 'touch' }
      ).catch(() => {});
    } catch (_e) {
      // 忽略不支持震动的设备
    }
  }
}

@Entry
@Component
struct Index {
  @StorageLink('safeTopPx') safeTopPx: number = 100;
  @StorageLink('safeBottomPx') safeBottomPx: number = 48;
  @State private webOpacity: number = 0;
  @State private webScale: number = 0.985;

  private webController: webview.WebviewController = new webview.WebviewController();
  private nativeBridge: HarmonyNativeBridge = new HarmonyNativeBridge(
    () => this.getUIContext().getHostContext() as common.Context,
    this.webController
  );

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
      Web({
        src: `${VIRTUAL_HOST}index.html`,
        controller: this.webController,
        renderMode: RenderMode.ASYNC_RENDER
      })
        .width('100%')
        .layoutWeight(1)
        .backgroundColor('#F4F4F6')
        .opacity(this.webOpacity)
        .scale({ x: this.webScale, y: this.webScale })
        .overScrollMode(OverScrollMode.ALWAYS)
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .fileAccess(true)
        .databaseAccess(true)
        .mixedMode(MixedMode.Compatible)
        .javaScriptProxy({
          object: this.nativeBridge,
          name: 'harmonyBridge',
          methodList: ['saveExportFile', 'webDavRequest', 'haptic'],
          controller: this.webController
        })
        .onPageEnd(() => {
          if (this.webOpacity < 1) {
            this.getUIContext().animateTo({
              curve: curves.interpolatingSpring(0, 1, 228, 30)
            }, () => {
              this.webOpacity = 1;
              this.webScale = 1;
            });
          }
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
      top: this.getUIContext().px2vp(this.safeTopPx),
      bottom: this.getUIContext().px2vp(this.safeBottomPx)
    })
  }
}
