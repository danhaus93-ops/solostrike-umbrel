import React from 'react';
import { word } from '../words.js';
import { APP_NAME } from '../coin.js';
import { lsCopyOrShow } from '../clipboard.js';
import { pageFacts, pageOnly, chatText, PAGE_GONE } from '../report.js';
import { sendReport } from './ReportProblem.jsx';

// ═══════════════════════════════════════════════════════════════════════════
// ErrorBoundary — catches rendering errors in children, shows fallback UI.
//
// Two usage modes:
//   <ErrorBoundary fullscreen>  → wraps <App /> in main.jsx, viewport-sized
//                                  fallback if anything anywhere crashes
//   <ErrorBoundary label={id}>  → wraps each carousel slot in App.jsx, a
//                                  per-card fallback if one card crashes
//                                  while the other 13 keep working
//
// Caught errors are pushed to the existing _ssDebug.errors stream so they
// appear in debug exports (the same place window.onerror entries land).
// ═══════════════════════════════════════════════════════════════════════════

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, report: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // Hook into the existing debug stream — keeps a single source of truth
    // for "what went wrong recently" that testers can export and share.
    if (typeof window !== 'undefined' && window._ssDebug && Array.isArray(window._ssDebug.errors)) {
      try {
        window._ssDebug.errors.push({
          ts: Date.now(),
          msg: String(error?.message || 'React error').slice(0, 200),
          src: 'ErrorBoundary' + (this.props.label ? `:${this.props.label}` : ''),
          lineno: 0,
          colno: 0,
          stack: String(errorInfo?.componentStack || '').slice(0, 500),
        });
        // Keep the array bounded (matches the 30-item cap used elsewhere)
        while (window._ssDebug.errors.length > 30) window._ssDebug.errors.shift();
      } catch {}
    }
    // Always log so it shows up in container logs / DevTools / iOS console wrap
    console.error('[ErrorBoundary]', this.props.label || '(root)', error);
  }

  handleRetry = () => {
    // Resets state — children re-mount fresh. If the error is deterministic
    // (bad state), this'll just re-trigger and the user can FULL RELOAD.
    this.setState({ hasError: false, error: null });
  };

  handleReload = () => {
    if (typeof window !== 'undefined') window.location.reload();
  };

  // 3.9.64: for one card, Settings open at Help, where the error stands among the facts. When all of the page is gone
  // there are no Settings: the report goes at once, and what goes along stands under the button. report: null, 'sending', 'sent' or 'failed'
  handleReport = async () => {
    if (!this.props.fullscreen) { window.dispatchEvent(new Event('ls-report')); return; }
    const root = document.documentElement, page = pageFacts(window, { theme: root.dataset.theme, lang: root.lang }), text = String(this.state.error?.message || 'React error').slice(0, 240);
    if (this.state.report === 'failed') { lsCopyOrShow(chatText(APP_NAME, `${PAGE_GONE}: ${text}`, pageOnly(page, APP_NAME)), (this.props.tt || word)('Copy this')); return; }
    this.setState({ report: 'sending' });
    const r = await sendReport({ said: PAGE_GONE, crash: true, page: { ...page, errors: [...page.errors.slice(-6), { at: Date.now(), text, where: 'ErrorBoundary' }] } });
    this.setState({ report: r.ok ? 'sent' : 'failed' });
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    const fullscreen = !!this.props.fullscreen;
    const label = this.props.label || '';
    const _t = this.props.tt || word;

    const fallback = (
      <div style={{
        background: 'var(--bg-surface, #171717)',
        border: '1px solid var(--amber, #f59e0b)',
        borderRadius: 6,
        padding: '1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        height: '100%',
        boxSizing: 'border-box',
        fontFamily: "var(--fm, ui-monospace, 'SF Mono', Menlo, Consolas, monospace)",
        minWidth: 0,
        maxWidth: '100%',
        overflow: 'hidden',
      }}>
        <div style={{
          color: 'var(--amber, #f59e0b)',
          fontSize: '0.75rem',
          fontWeight: 'bold',
          letterSpacing: '0.05em',
        }}>
          {_t('▸ ERROR')}{label ? ` — ${label}` : ''}
        </div>
        <div style={{
          color: 'var(--text-2, #a3a3a3)',
          fontSize: '0.75rem',
          lineHeight: 1.4,
        }}>
          {_t('A rendering error was caught before it could crash the app.')}
        </div>
        {this.state.error?.message && (
          <div style={{
            background: 'var(--bg-void, #0a0a0a)',
            border: '1px solid var(--border, #262626)',
            borderRadius: 4,
            padding: '0.4rem 0.6rem',
            fontSize: '0.65rem',
            color: 'var(--text-2, #a3a3a3)',
            wordBreak: 'break-word',
            maxHeight: 120,
            overflow: 'auto',
          }}>
            {this.state.error.message}
          </div>
        )}
        <div style={{
          display: 'flex',
          gap: '0.4rem',
          marginTop: 'auto',
          paddingTop: '0.5rem',
          flexWrap: 'wrap',
        }}>
          <button
            onClick={this.handleRetry}
            style={{
              background: 'var(--amber, #f59e0b)',
              color: 'var(--bg-void, #0a0a0a)',
              border: 'none',
              borderRadius: 4,
              padding: '0.4rem 1rem',
              fontFamily: 'inherit',
              fontSize: '0.7rem',
              fontWeight: 'bold',
              cursor: 'pointer',
              letterSpacing: '0.05em',
            }}
          >
            {_t('RETRY')}
          </button>
          <button
            onClick={this.handleReload}
            style={{
              background: 'transparent',
              color: 'var(--text-2, #a3a3a3)',
              border: '1px solid var(--text-3, #737373)',
              borderRadius: 4,
              padding: '0.4rem 0.75rem',
              fontFamily: 'inherit',
              fontSize: '0.7rem',
              cursor: 'pointer',
            }}
          >
            {_t('RELOAD')}
          </button>
          <button
            data-report-card=""
            onClick={this.handleReport}
            disabled={this.state.report === 'sending' || this.state.report === 'sent'}
            style={{
              background: 'transparent',
              color: 'var(--text-2, #a3a3a3)',
              border: '1px solid var(--text-3, #737373)',
              borderRadius: 4,
              padding: '0.4rem 0.75rem',
              fontFamily: 'inherit',
              fontSize: '0.7rem',
              cursor: 'pointer',
            }}
          >
            {this.state.report === 'sending' ? _t('Sending…') : this.state.report === 'sent' ? `✓ ${_t('Sent. Thank you!')}` : this.state.report === 'failed' ? _t('Copy for Discord or Reddit') : _t('Report a problem')}
          </button>
        </div>
        {fullscreen && this.state.report !== 'sent' && (
          <div data-report-note="" style={{ color: 'var(--text-2, #a3a3a3)', fontSize: '0.65rem', lineHeight: 1.45 }}>
            {this.state.report === 'failed' ? _t('It could not be sent. Try again later, or copy it and post it on Discord or Reddit.') : `${_t('Report a problem')}: ${_t('Versions, your miners’ models, what is switched on, and the last errors. No addresses, no IPs, no names.')}`}
          </div>
        )}
      </div>
    );

    // Fullscreen mode: wrap in viewport-filling container. Used by main.jsx
    // outer boundary so the fallback fills the screen instead of collapsing
    // to content height.
    if (fullscreen) {
      return (
        <div style={{
          minHeight: '100vh',
          background: 'var(--bg-void, #0a0a0a)',
          padding: '1rem',
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <div style={{ width: 'min(480px, 100%)' }}>{fallback}</div>
        </div>
      );
    }

    return fallback;
  }
}
