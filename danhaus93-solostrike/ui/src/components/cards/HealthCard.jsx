// System Health (3.9.37): its six checks as lamps and four gauges: the disk, the memory the
// app uses, and how long since the last share and the last block.
import { look as lookId } from '../looks/look.js';
import { LookPiece } from '../looks/Found.jsx';
import React from 'react';
import { fmtDurationMs } from './num.js';
import { IS_CASH } from '../../coin.js';
import { said } from '../../words.js';
import { isSteam } from '../steam/calm.js';
import { AnyGauge, Card, useTick } from './kit.jsx';
import { Lamp } from './art.jsx';
import FitLine from '../FitLine.jsx';

const ROWS = [['containers', 'CONTAINERS'], ['api', 'API'], ['persistence', 'PERSISTENCE'], ['ckpool', IS_CASH ? 'POOL' : 'CKPOOL'], ['zmq', 'ZMQ'], ['disk', 'DISK']];
const HEAD = { green: ['ALL SYSTEMS GO', 'var(--green)'], amber: ['MINOR ISSUES', 'var(--amber)'], red: ['DEGRADED', 'var(--red)'] };
const COL = { green: 'var(--green)', amber: 'var(--amber)', red: 'var(--red)' };
const ago = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 90 ? `${s} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`; };

export default function HealthCard({ health, errored = false, onOpen, lastShareAt = null, lastBlockAt = null, tt = (x) => x }) {
  const now = useTick(5000);
  if (!health) return <Card id="health" title={tt('System Health')}><div className="lc-empty">{tt('Checking…')}</div></Card>;
  const [head, col] = HEAD[health.overall] || HEAD.amber, D = health.details || {}, mem = D.memoryUsage && D.memoryUsage.rss, free = Number.isFinite(D.diskFreePct) ? D.diskFreePct : parseInt((/(\d+)% free/.exec((health.checks && health.checks.disk && health.checks.disk.value) || '') || [])[1], 10);
  const share = lastShareAt ? Math.max(0, now - lastShareAt) : null, block = lastBlockAt ? Math.max(0, now - lastBlockAt) : null, look = !!lookId(), size = look ? 'var(--hg)' : 'min(46cqw, 31cqh - 22px, 176px)', mb = mem ? mem / 1048576 : null, top = mb > 1000 ? 4 : mb > 480 ? 1 : 0.5;
  const G = [
    Number.isFinite(free) && { k: 'disk', v: (100 - free) / 100, marks: [[0, '0'], [0.5, '50'], [1, '100']], warm: [0.8, 1], tone: free > 20 ? 'var(--green)' : free > 10 ? 'var(--amber)' : 'var(--red)', big: `${100 - free}%`, small: tt('disk used') },
    mb && { k: 'memory', v: mb / 1024 / top, marks: [[0, '0'], [0.5, top === 0.5 ? '256' : top === 1 ? '512' : '2 GB'], [1, top === 0.5 ? '512' : `${top} GB`]], warm: [0.85, 1], tone: 'var(--cyan)', big: mb >= 1000 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`, small: tt('memory') },
    share != null && { k: 'share', v: share / 120e3, marks: [[0, '0'], [0.5, '1'], [1, '2 min']], warm: [0.75, 1], tone: share < 6e4 ? 'var(--green)' : share < 6e5 ? 'var(--amber)' : 'var(--red)', big: ago(share), small: tt('since a share') },
    block != null && { k: 'block', v: block / 3600e3, marks: [[0, '0'], [0.5, '30'], [1, '60']], warm: [0.85, 1], tone: block < 36e5 ? 'var(--amber)' : 'var(--red)', big: ago(block), small: tt('since a block') },
  ].filter(Boolean);
  return (
    <Card id="health" title={tt('System Health')} onClick={onOpen ? () => onOpen(health) : undefined}>
      <div style={{ fontSize: 'clamp(.9rem,3.3cqh,1.15rem)', fontWeight: 700, letterSpacing: '.07em', lineHeight: 1.2, color: col, textShadow: `0 0 10px color-mix(in srgb, ${col} 45%, transparent)` }}>{tt(head)}{errored && <span className="lc-note" style={{ marginInlineStart: 8, fontWeight: 400, letterSpacing: 0 }}>{tt('· endpoint unreachable')}</span>}</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'clamp(5px,1.7cqh,13px) 10px' }}>
        {ROWS.map(([k, l]) => { const c = (health.checks && health.checks[k]) || {}, s = c.status || 'red'; return (
          <div key={k} className="lc-row" data-check={k} data-status={s} style={{ gap: 7 }}><Lamp color={COL[s] || COL.red}/><div className="lc-w"><div className="lc-lab" style={{ color: 'var(--text-1)' }}>{tt(l)}</div><FitLine as="div" className="lc-note lc-cut" or={[(said(c.value) || '').split(' · ')[1]]} title={said(c.value) || ''} style={{ fontSize: '.52rem', lineHeight: 1.3 }}>{said(c.value) || '—'}</FitLine></div></div>); })}
      </div>
      <div className={look ? 'lk-gauges' : 'lc-grow'} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', alignContent: 'space-evenly', justifyItems: 'center', gap: look ? '7px 2px' : 2 }}>
        {G.map(({ k, small, ...g }) => <div key={k} data-gauge={k} style={{ textAlign: 'center' }}><AnyGauge {...g} label={`${g.big} ${small}`} size={size}/><span className="lc-lab" style={{ marginTop: isSteam() ? -2 : look ? 2 : -8 }}>{small}</span></div>)}
      </div>
      <LookPiece k="health" h={136} className="lk-gap"/>
      <div className="lc-row t3" style={{ justifyContent: 'space-between' }}><span className="lc-note lc-cut">{D.uptime > 0 ? tt('up {n}').replace('{n}', fmtDurationMs(D.uptime)) : ''}</span>{onOpen && <span className="lc-note lc-c" style={{ whiteSpace: 'nowrap' }}>{tt('Tap for the details')} ▸</span>}</div>
    </Card>
  );
}
