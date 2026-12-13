import { app } from 'electron';
import updaterPkg from 'electron-updater';

const { autoUpdater } = updaterPkg;

export interface UpdateCheckResult {
  status: 'dev-skipped' | 'available' | 'not-available' | 'error';
  version?: string;
  message: string;
}

export function initAutoUpdater(): void {
  if (!app.isPackaged) {
    return;
  }
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
}

export async function checkForAppUpdates(): Promise<UpdateCheckResult> {
  if (!app.isPackaged) {
    return {
      status: 'dev-skipped',
      message: 'Auto-update hanya aktif pada aplikasi terpaket (production build).',
    };
  }
  try {
    const res = await autoUpdater.checkForUpdates();
    const nextVersion = res?.updateInfo?.version;
    if (nextVersion && nextVersion !== app.getVersion()) {
      return {
        status: 'available',
        version: nextVersion,
        message: `Versi baru tersedia: v${nextVersion}`,
      };
    }
    return {
      status: 'not-available',
      version: app.getVersion(),
      message: `Aplikasi sudah versi terbaru (v${app.getVersion()}).`,
    };
  } catch (err) {
    return {
      status: 'error',
      message: err instanceof Error ? err.message : String(err),
    };
  }
}
