import { AbilityConstant, UIAbility, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { hilog } from '@kit.PerformanceAnalysisKit';

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    hilog.info(0x0000, 'DailyCostHM', 'EntryAbility onCreate');
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    windowStage.getMainWindow((err, win) => {
      if (!err && win) {
        win.setWindowLayoutFullScreen(true).catch(() => {});
        win.setWindowSystemBarProperties({
          statusBarColor: '#00000000',
          navigationBarColor: '#00000000',
          statusBarContentColor: '#1E293B',
          navigationBarContentColor: '#1E293B'
        }).catch(() => {});

        try {
          const topArea = win.getWindowAvoidArea(window.AvoidAreaType.TYPE_SYSTEM);
          const bottomArea = win.getWindowAvoidArea(window.AvoidAreaType.TYPE_NAVIGATION_INDICATOR);
          AppStorage.setOrCreate<number>('safeTopPx', topArea.topRect.height);
          AppStorage.setOrCreate<number>('safeBottomPx', bottomArea.bottomRect.height);
        } catch (_e) {
          AppStorage.setOrCreate<number>('safeTopPx', 100);
          AppStorage.setOrCreate<number>('safeBottomPx', 48);
        }
      }
    });

    windowStage.loadContent('pages/Index', (err) => {
      if (err.code) {
        hilog.error(0x0000, 'DailyCostHM', 'Failed to load Index: %{public}s', JSON.stringify(err));
      }
    });
  }
}
