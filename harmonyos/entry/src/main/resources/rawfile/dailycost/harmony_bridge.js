(function () {
  'use strict';

  // 拦截浏览器端 <a download="..." href="blob:... / data:..."> 导出行为，桥接到鸿蒙原生文件保存器
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    try {
      var downloadName = this.getAttribute('download');
      var href = this.getAttribute('href') || '';
      if (downloadName && window.harmonyBridge && typeof window.harmonyBridge.saveExportFile === 'function') {
        if (href.indexOf('blob:') === 0) {
          fetch(href).then(function (r) { return r.blob(); }).then(function (blob) {
            var reader = new FileReader();
            reader.onloadend = function () {
              var result = String(reader.result || '');
              var commaIdx = result.indexOf(',');
              var b64 = commaIdx >= 0 ? result.substring(commaIdx + 1) : result;
              window.harmonyBridge.saveExportFile(downloadName, b64, true);
            };
            reader.readAsDataURL(blob);
          }).catch(function () {});
          return;
        }
        if (href.indexOf('data:') === 0) {
          var idx = href.indexOf(',');
          if (idx >= 0) {
            var meta = href.substring(0, idx);
            var payload = href.substring(idx + 1);
            var isBase64 = meta.indexOf(';base64') >= 0;
            window.harmonyBridge.saveExportFile(downloadName, isBase64 ? payload : decodeURIComponent(payload), isBase64);
            return;
          }
        }
      }
    } catch (_e) {}
    return origClick.apply(this, arguments);
  };
})();
