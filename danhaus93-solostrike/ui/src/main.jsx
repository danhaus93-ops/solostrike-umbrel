import './storage.js';
import { mountHall } from './components/steam/hall.js';
import React from 'react'
import ReactDOM from 'react-dom/client'
import App, { ensureApiKey, getApiKey, loadPorts } from './App.jsx'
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

// Behind the cards: the moving blocks (rev63), or a look's own hall. A new look takes the old one down (3.9.56)
let hung = 0;
function backdrop() {
  if (typeof document === 'undefined') return;
  const mine = ++hung, old = window.__ssAnimatedBg; window.__ssAnimatedBg = null;
  if (old && old.destroy) try { old.destroy(); } catch (e) { /* it is gone */ }
  for (const id of ['ss-animated-bg', 'ls-hall']) { const e = document.getElementById(id); if (e) e.remove(); }
  // the Steampunk theme has a painted hall instead (global.css), with its own machinery (hall.js)
  const look = document.documentElement.getAttribute('data-theme') || '';
  if (/steam/.test(look)) { mountHall(); return; }
  // so have LoneStrike Cash's own looks (looks.css): nothing to run behind it
  if (/^cash-(note|vault|roll|jade|bare)$/.test(look)) return;
  const bgCanvas = document.createElement('canvas');
  bgCanvas.id = 'ss-animated-bg';
  bgCanvas.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(bgCanvas, document.body.firstChild);
  // v1.11.47: pass theme to bg renderer (handles Paper Light's blueprint branch)
  setTimeout(() => {
    if (mine !== hung) return;
    const theme = getThemeById(window.__ssCurrentThemeId || 'classic');
    let still = false; try { still = localStorage.getItem('ss_performance_mode_v1') === 'true'; } catch (e) {}
    window.__ssAnimatedBg = createAnimatedBackground(bgCanvas, { theme, hex: IS_CASH, still });      // one picture in Performance Mode
  }, 0);
}
backdrop();

// v3.3.0: claim the API key (TOFU) BEFORE first render so the initial /api
// burst and the WebSocket carry it. finally() not then(): render even if the
// claim fails (already claimed elsewhere / offline) — App then prompts for a
// paste, the intended additional-device flow, rather than hard-failing.
let root = null, look = 0;
const show = () => root.render(
  <React.StrictMode>
    <ErrorBoundary fullscreen key={look}>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
const start = () => { if (!root) root = ReactDOM.createRoot(document.getElementById('root')); show(); };
// 3.9.71: a browser that has its key doesn't wait for the ports for ever. Away from home the app opens from the phone's own
// store, and then its first question gets no answer for a minute: until that was over there was nothing but the wall, without
// a word. (Drawn again once they are here: what shows a port reads it then)
const known = getApiKey() ? setTimeout(start, 1500) : 0;
Promise.allSettled([ensureApiKey(), loadPorts()]).then(() => { clearTimeout(known); start(); });

// A new look: everything is drawn anew, and the page stays (3.9.56). Until then the page was loaded again, and with it the
// sound was gone until the next tap, which no browser lets a page do without. Gavin: "still make the sound work without
// having to do that?" What a picture was made of for one look is kept under that look's name, never just once.
window.addEventListener('ls-look', () => {
  if (!root) { window.location.reload(); return; }
  const id = shownThemeId(); applyThemeCSS(id); applyThemeColorMeta(id); window.__ssCurrentThemeId = id;
  backdrop(); look++; show(); window.scrollTo(0, 0);
});
