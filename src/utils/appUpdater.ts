import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';

export interface NativeAppInfo {
  versionName: string;
  versionCode: number;
  packageName: string;
  canInstallPackages: boolean;
}

export interface DownloadProgressEvent {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
}

interface AppUpdaterPluginInterface {
  getAppInfo(): Promise<NativeAppInfo>;
  openUrl(options: { url: string }): Promise<{ opened: boolean }>;
  openInstallPermissionSettings(): Promise<{ opened: boolean }>;
  downloadAndInstall(options: { url: string }): Promise<{ status: string }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: DownloadProgressEvent) => void
  ): Promise<PluginListenerHandle>;
}

export const AppUpdater = registerPlugin<AppUpdaterPluginInterface>('AppUpdater');

export interface RemoteReleaseInfo {
  versionName: string;
  versionCode: number;
  apkUrl: string;
  publishedAt: string;
  notes: string;
}

const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/vincenzodercole11/puglia-home-radar/releases/latest';
export const DIRECT_LATEST_APK_URL =
  'https://github.com/vincenzodercole11/puglia-home-radar/releases/latest/download/puglia-radar.apk';

export function isNativeAndroidApk(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function fetchLatestReleaseInfo(): Promise<RemoteReleaseInfo | null> {
  try {
    const resp = await fetch(`${GITHUB_LATEST_RELEASE_API}?t=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
      },
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const tag: string = String(data.tag_name || 'v1.0.0');
    const cleanVersion = tag.replace(/^v/i, '');
    const body: string = String(data.body || '');

    // Extract deterministic [versionCode:105] from release body, or derive 100 + patch
    let versionCode = 100;
    const codeMatch = body.match(/\[versionCode:(\d+)\]/i);
    if (codeMatch) {
      versionCode = Number(codeMatch[1]);
    } else {
      const parts = cleanVersion.split('.').map((n) => parseInt(n, 10) || 0);
      versionCode = 100 + (parts[2] || 0);
    }

    const apkAsset = Array.isArray(data.assets)
      ? data.assets.find((a: { name?: string; browser_download_url?: string }) =>
          String(a.name || '').endsWith('.apk')
        )
      : null;

    return {
      versionName: cleanVersion,
      versionCode,
      apkUrl: apkAsset?.browser_download_url || DIRECT_LATEST_APK_URL,
      publishedAt: String(data.published_at || ''),
      notes: body,
    };
  } catch {
    return null;
  }
}
