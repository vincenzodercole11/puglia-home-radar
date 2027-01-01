import React from 'react';
import { Capacitor } from '@capacitor/core';

export function normalizeExternalUrl(raw?: string): string {
  if (!raw) return '#';
  try {
    return new URL(raw.trim()).href;
  } catch {
    return encodeURI(raw.trim());
  }
}

/**
 * Reliable external URL opener across:
 * - Android In-App WebViews (`; wv)`), Telegram/Chat in-app browsers where `target="_blank"` is silently ignored
 * - iOS Standalone PWA & In-App WebViews
 * - Capacitor Native WebView
 * - Standard Desktop & Mobile Chrome / Safari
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

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isAndroidWebView = /;\s*wv\)|\bVersion\/\d+\.\d+\s+Chrome\/[^\s]+\s+Mobile/i.test(ua);
  const isIosWebView = /(iPhone|iPod|iPad)(?!.*Safari)/i.test(ua);
  const isCapacitor = Capacitor.isNativePlatform();

  // In WebViews / Capacitor, <a target="_blank"> is silently dropped because onCreateWindow is false.
  // Navigating top-level frame opens external browser (in Capacitor) or loads the ad directly (with Back button support in WebViews).
  if (isCapacitor || isAndroidWebView || isIosWebView) {
    e.preventDefault();
    window.location.assign(url);
    return;
  }

  // In regular browsers / installed PWAs, try window.open on click to guarantee popup isn't silently swallowed;
  // fallback to location.assign if window.open returns null.
  e.preventDefault();
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (!opened) {
    window.location.assign(url);
  }
}
