import './storage.js';
import { mountHall } from './components/steam/hall.js';
import React from 'react'
import ReactDOM from 'react-dom/client'
import App, { ensureApiKey, loadPorts } from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
// v3.7.7: fonts ship with the app instead of loading from Google Fonts (the
// same families and weights index.html used to request).
import '@fontsource/chakra-petch/300.css'
import '@fontsource/chakra-petch/400.css'
import '@fontsource/chakra-petch/500.css'
import '@fontsource/chakra-petch/600.css'
import '@fontsource/chakra-petch/700.css'
import '@fontsource/jetbrains-mono/300.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
import './styles/global.css'
import './styles/looks.css'
import './styles/looks-roll.css'
import './styles/looks-jade.css'
import { createAnimatedBackground } from './animated-bg-webgl.js'
import { shownThemeId, getThemeById, applyThemeCSS, applyThemeColorMeta } from './themes.js'
import { IS_CASH, APP_NAME } from './coin.js'

// v1.11.47: apply the persisted theme BEFORE the animated bg initializes,
// so the bg sees the correct theme.special flag (Paper Light needs the
// 2D blueprint branch instead of WebGL).
;(() => {
  if (typeof document === 'undefined') return;
  // 3.9.17: a holiday look being previewed in this tab, else the saved theme
  const themeId = shownThemeId();
  applyThemeCSS(themeId);
  // LoneStrike Cash: its own name in the tab and on the Home Screen
  if (IS_CASH) {
    document.title = APP_NAME;
    document.documentElement.classList.add('ls-cash');
    const t = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (t) t.setAttribute('content', APP_NAME);
  }
  // v1.11.47: also sync the <meta name="theme-color"> on boot so the OS-level
  // chrome (status bar background, PWA splash, etc.) matches the active theme.
  // The static default in index.html (#F5A623 / Classic amber) covers the
  // window before this script runs.
  applyThemeColorMeta(themeId);
  // Expose for App.jsx to read on mount
  window.__ssCurrentThemeId = themeId;
})();

// rev63 premium pass — animated WebGL background mounted behind #root.
;(() => {
  if (typeof document === 'undefined') return;
  // the Steampunk theme has a painted hall instead (global.css), with its own machinery (hall.js)
  const look = document.documentElement.getAttribute('data-theme') || '';
  if (/steam/.test(look)) { mountHall(); return; }
  // so have LoneStrike Cash's own looks (looks.css): nothing to run behind it
  if (/^cash-(note|vault|roll|jade)$/.test(look)) return;
  const bgCanvas = document.createElement('canvas');
  bgCanvas.id = 'ss-animated-bg';
  bgCanvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(bgCanvas, document.body.firstChild);
  // v1.11.47: pass theme to bg renderer (handles Paper Light's blueprint branch)
  setTimeout(() => {
    const theme = getThemeById(window.__ssCurrentThemeId || 'classic');
    let still = false; try { still = localStorage.getItem('ss_performance_mode_v1') === 'true'; } catch (e) {}
    const bgInstance = createAnimatedBackground(bgCanvas, { theme, hex: IS_CASH, still });      // one picture in Performance Mode
    // Expose bg instance so App.jsx can call setTheme() on theme switch.
    // For Paper Light <-> dark theme transitions the bg needs full rebuild
    // (one is WebGL, the other is canvas 2D); App.jsx handles that via a
    // page-level reload trigger if special flag differs.
    window.__ssAnimatedBg = bgInstance;
  }, 0);
})();

// v3.3.0: claim the API key (TOFU) BEFORE first render so the initial /api
// burst and the WebSocket carry it. finally() not then(): render even if the
// claim fails (already claimed elsewhere / offline) — App then prompts for a
// paste, the intended additional-device flow, rather than hard-failing.
Promise.allSettled([ensureApiKey(), loadPorts()]).then(() => {
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary fullscreen>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
)
})
