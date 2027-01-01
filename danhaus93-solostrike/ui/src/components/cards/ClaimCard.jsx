// Claim Jumpers + Solo Strikes (3.9.37): who found the network's last blocks, the solo
// miners among them, and a case for the blocks you find, empty but for its plate until
// the first one.
import React from 'react';
import { fmtNum, timeAgo } from './num.js';
import { TICKER, explorerBlockUrl } from '../../coin.js';
import ShareButton, { ShareIcon } from '../ShareButton.jsx';
import { drawBlock } from '../../share-picture.js';
import { blockFeedRows, linkableHash } from '../../blockIssues.js';
import { said, when } from '../../words.js';
import { Case, Ghost, Trophy } from './art.jsx';
import { Card, Csv, List, Part, fiveTones } from './kit.jsx';

export default function ClaimCard({ topFinders, seen = 0, soloSeen, blocks, issues, elsewhere, blockAlert, workers, nameOf = (x) => x, lang = 'en', tt = (x) => x }) {
  const F = (topFinders || []).filter(Boolean).slice(0, 5), TONE = fiveTones(), all = F.reduce((a, f) => a + f.count, 0) || 1, solo = (soloSeen || []).filter(Boolean).slice(0, 3), rows = blockFeedRows(blocks, issues, elsewhere), found = rows.filter((r) => r.kind === 'found'), newest = found[0], n = (blocks || []).length;
  const day = (t) => when(t, { month: 'short', day: 'numeric', year: 'numeric' }, lang);
  return (
    <Card id="jumpers" title={tt('Claim Jumpers')} right={F.length ? <span className="lc-hr" style={{ color: 'var(--text-2)' }}>{tt('the last {n} blocks').replace('{n}', Math.max(seen, all))}</span> : null}>
      {F.length > 0 && (
        <div>
          <div style={{ display: 'flex', gap: 2, height: 'clamp(12px,3.6cqh,22px)', borderRadius: 5, overflow: 'hidden' }} aria-hidden="true">{F.map((f, i) => <i key={f.name} style={{ flex: f.count, background: TONE[i] }}/>)}</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'clamp(2px,.9cqh,7px) 16px', marginTop: 'clamp(4px,1.2cqh,9px)' }}>
            {F.map((f, i) => <div key={f.name} className="lc-row" style={{ gap: 6 }} data-finder={f.name}><i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, flex: 'none', background: TONE[i] }}/><span className="lc-w lc-cut" style={{ fontSize: '.64rem', fontWeight: 600 }}>{f.name}</span><span className="lc-mono" style={{ fontSize: '.64rem', fontWeight: 600 }}>{f.count}</span></div>)}
          </div>
        </div>
      )}
      {solo.length > 0 && (
        <Part title={tt('Solo miners who hit lately')}>
          {solo.map((b, i) => <div key={b.h} className={`lc-row lc-line${i === 2 ? ' t1' : i === 1 ? ' t3' : ''}`} style={{ padding: 'clamp(1px,.7cqh,5px) 0' }} data-solo={b.h}><span className="lc-mono" style={{ fontSize: '.68rem', fontWeight: 700 }}>{fmtNum(b.h)}</span><span className="lc-w lc-g lc-cut" style={{ fontSize: '.64rem', fontWeight: 600 }}>{b.pool}</span><span className="lc-note" style={{ whiteSpace: 'nowrap' }}>{timeAgo(b.t)}</span></div>)}
        </Part>
      )}
      <Part grow title={tt('Solo Strikes — {n} total').replace('{n}', n)} right={n > 0 ? <Csv of="blocks" style={{ padding: '4px 0 4px 10px' }}>{tt('⬇ CSV')}</Csv> : null}>
        <Case lit={!!newest} n={found.length} plate={newest ? [`#${fmtNum(newest.block.height)}${found.length > 3 ? ` +${found.length - 1}` : ''}`, [newest.block.finder ? nameOf(newest.block.finder) : '', newest.ts ? day(newest.ts) : ''].filter(Boolean).join(' · ')] : [tt('Reserved for your first block'), tt('No. {n}').replace('{n}', '________')]}>
          {newest ? found.slice(0, 3).map((r, i) => <Trophy key={r.key} r={r} i={i} of={Math.min(3, found.length)} main={i === 0} hot={!!blockAlert && i === 0}/>) : <Ghost/>}
        </Case>
        {rows.length > 0 && (
          <List style={{ flex: '0 1 auto', maxHeight: '22cqh', marginTop: 'clamp(3px,1cqh,8px)' }}>
            {rows.map((r) => (r.kind === 'elsewhere' ? (
              <div key={r.key} className="lc-row lc-line" data-elsewhere={r.block.height} style={{ padding: '4px 0' }}><b className="lc-mono" style={{ fontSize: '.68rem', color: 'var(--text-2)' }}>#{fmtNum(r.block.height)}</b><span className="lc-w lc-note lc-cut">{tt('found on another pool, paid to you')}</span><span className="lc-note" style={{ whiteSpace: 'nowrap' }}>{r.ts ? timeAgo(r.ts) : ''}</span>{linkableHash(r.block.hash) && <a href={explorerBlockUrl(r.block.hash)} target="_blank" rel="noopener noreferrer" aria-label={`#${r.block.height}`} style={{ color: 'var(--text-2)', fontSize: 12, padding: '2px 4px' }}>↗</a>}</div>
            ) : r.kind === 'lost' ? (
              <div key={r.key} className="lc-row lc-line ls-block-lost" style={{ padding: '4px 0' }}><span className="lc-r" style={{ fontSize: 13 }}>✕</span><div className="lc-w"><div className="lc-r lc-cut" style={{ fontSize: '.66rem', fontWeight: 600 }}>{said(r.issue.title)}</div><div className="lc-note lc-cut">{r.issue.finder ? `${nameOf(r.issue.finder)} · ` : ''}{r.issue.reason || (r.issue.kind === 'unsubmitted' ? tt('node did not answer') : tt('lost'))}</div></div><span className="lc-note" style={{ whiteSpace: 'nowrap' }}>{r.ts ? timeAgo(r.ts) : ''}</span></div>
            ) : (
              <div key={r.key} className="lc-row lc-line ls-block-found" style={{ padding: '4px 0' }}><b className="lc-g lc-mono" style={{ fontSize: '.68rem' }}>#{fmtNum(r.block.height)}</b><span className="lc-w lc-note lc-cut">{r.block.finder ? nameOf(r.block.finder) : linkableHash(r.block.hash) ? '' : tt('hash unknown')}</span><span className="lc-note" style={{ whiteSpace: 'nowrap' }}>{r.ts ? timeAgo(r.ts) : ''}</span>{linkableHash(r.block.hash) && <a href={explorerBlockUrl(r.block.hash)} target="_blank" rel="noopener noreferrer" aria-label={`#${r.block.height}`} style={{ color: 'var(--text-2)', fontSize: 12, padding: '2px 4px' }}>↗</a>}
                <ShareButton className="lc-link" style={{ padding: '3px 2px 3px 4px' }} kind={`block-${r.block.height || ''}`} tt={tt} draw={() => { const w = (workers || []).find((x) => x.name === r.block.finder); return drawBlock({ height: r.block.height, paid: r.block.reward > 0 ? `${(+r.block.reward).toFixed(3)} ${TICKER}` : null, who: r.block.finder ? nameOf(r.block.finder) : '', hr: w ? w.hashrate24h || w.hashrate1h || w.hashrate || 0 : 0, at: r.ts }, tt); }}><ShareIcon/></ShareButton></div>
            )))}
          </List>
        )}
      </Part>
    </Card>
  );
}
