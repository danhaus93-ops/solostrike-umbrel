// Steampunk: the engine that runs on the node, and what its lamps are, left to right:
// the node, its sync, ZMQ.
import React from 'react';
import { IS_CASH } from '../../coin.js';
import { zmqBadge } from '../../zmqBadge.js';
import Engine from './Engine.jsx';

export default function NodeEngine({ connected, sync, zmq, tt = (x) => x }) {
  const z = zmq ? zmqBadge(zmq).color : null, state = [connected ? 'green' : 'red', !connected || !sync ? null : sync.warn ? 'amber' : 'green', z === 'var(--green)' ? 'green' : z === 'var(--amber)' ? 'amber' : z === 'var(--red)' ? 'red' : null];
  return (
    <div style={{flex:1, minHeight:0, display:'flex', flexDirection:'column', marginTop:6}}>
      <div className="ls-bay" style={{flex:'1 1 0', minHeight:0, position:'relative'}}><Engine cash={IS_CASH} run={!connected ? 0 : sync && sync.warn ? .4 : 1} lamps={state}/></div>
      <div className="ls-lamps" style={{display:'flex', justifyContent:'center', flexWrap:'wrap', gap:'2px 16px', padding:'6px 0 2px', flexShrink:0, fontFamily:'var(--fd)', fontSize:'0.55rem', letterSpacing:'0.12em', textTransform:'uppercase', color:'var(--text-2)'}}>
        {[tt('Node'), tt('Sync'), 'ZMQ'].map((t, i) => <span key={i} style={{display:'inline-flex', alignItems:'center', gap:5}}><span style={{width:6, height:6, borderRadius:'50%', background:state[i] ? `var(--${state[i]})` : 'var(--text-3)', boxShadow:state[i] ? `0 0 6px var(--${state[i]})` : 'none'}}/>{t}</span>)}
      </div>
    </div>
  );
}
