import React,{useState} from 'react';
import {peerTubeEmbed} from '../../src/shared/peertube';
import {t} from '../shared/i18n';
export function PeerTubePlayer({url,link}:{url:string;link:string}){const [playing,setPlaying]=useState(false);const safe=peerTubeEmbed(url,link);if(!safe||new URL(safe).origin===location.origin)return null;return <div className="sw-link-preview">{playing?<iframe className="sw-link-embed" src={safe} title={t('Embedded video')} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation" allow="fullscreen; encrypted-media; picture-in-picture" allowFullScreen/>:<button type="button" className="sw-secondary" onClick={()=>setPlaying(true)}>▶ {t('Play video')}</button>}</div>}
