// Copying text from the dashboard, which most people open over plain http.
//
// navigator.clipboard exists only on secure pages (https, localhost). On
// http:// the copy goes through a hidden textarea and execCommand('copy').
// 3.8.6: iOS Safari copies from a textarea only when the selection is set
// with setSelectionRange, and focusing a normal-size field makes it zoom or
// scroll, so the textarea is the one clipboard.js uses on iOS: readonly,
// 12pt, parked off-screen at the current scroll position. execCommand reports
// a failed copy by returning false, not by throwing, so callers get that
// result instead of assuming success.
import { word } from './words.js';

export function lsCopyText(text) {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(value).catch(() => {});
      return true;
    }
  } catch (e) { /* fall through to the textarea */ }
  let ta = null;
  try {
    ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    const top = window.pageYOffset || (document.documentElement && document.documentElement.scrollTop) || 0;
    ta.style.cssText = `position:absolute;left:-9999px;top:${top}px;font-size:12pt;border:0;padding:0;margin:0;`;
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, value.length);
    return document.execCommand('copy') === true;
  } catch (e) {
    return false;
  } finally {
    if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
    try { const sel = window.getSelection && window.getSelection(); if (sel) sel.removeAllRanges(); } catch (e) { /* nothing selected */ }
  }
}

// Copy, or when the browser refuses, show the text in a box to copy by hand.
// Returns true only when the text really reached the clipboard, so a button
// says COPIED only then.
export function lsCopyOrShow(text, label = word('Copy this')) {
  if (lsCopyText(text)) return true;
  try { window.prompt(label, String(text ?? '')); } catch (e) { /* no dialogs here */ }
  return false;
}
