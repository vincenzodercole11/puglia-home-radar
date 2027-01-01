import React from 'react';
import { Capacitor } from '@capacitor/core';
import { AppUpdater } from './appUpdater';

export function normalizeExternalUrl(raw?: string): string {
  if (!raw) return '#';
  try {
    return new URL(raw.trim()).href;
  } catch {
    return encodeURI(raw.trim());
  }
}

/**
 * Universal external URL handler:
 * - On Native Capacitor Android APK: launches real Android Intent.ACTION_VIEW directly via AppUpdater.openUrl()
 * - On In-App Android/iOS WebViews (; wv)): navigates top window directly (since <a target="_blank"> is disabled in system WebViews)
 * - On normal Chrome / Safari / Installed PWA: lets the native <a href="..." target="_blank" rel="noopener noreferrer"> work untouched!
 */
export function handleExternalLinkClick(
  e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>,
  rawUrl?: string
): void {
  e.stopPropagation();
  const url = normalizeExternalUrl(rawUrl);
  if (!url || url === '#') {
    e.preventDefault();
    return;
  }

  if (Capacitor.isNativePlatform()) {
    e.preventDefault();
    AppUpdater.openUrl({ url }).catch(() => {
      window.location.assign(url);
    });
    return;
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isAndroidInAppWebView = /;\s*wv\)/i.test(ua);
  const isIosInAppWebView = /(iPhone|iPod|iPad)(?!.*Safari)/i.test(ua) && !window.matchMedia('(display-mode: standalone)').matches;

  if (isAndroidInAppWebView || isIosInAppWebView) {
    e.preventDefault();
    window.location.assign(url);
    return;
  }

  // Standard Chrome, Safari, and Standalone PWA: let native <a target="_blank"> open cleanly!
  if (e.currentTarget.tagName !== 'A') {
    e.preventDefault();
    window.open(url, '_blank');
  }
}
