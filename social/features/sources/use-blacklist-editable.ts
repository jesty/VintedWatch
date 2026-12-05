import {useState,useEffect} from 'react';
import {blacklistRequest} from '../../blacklist';
export function useBlacklistEditable(page:string){
 const [blacklistEditable,setBlacklistEditable]=useState(false);
 useEffect(()=>{setBlacklistEditable(false);if(page!=='/social/settings')return;let active=true;void blacklistRequest('/api/blacklist').then(d=>{if(active)setBlacklistEditable(Boolean(d.editable))}).catch(()=>{});return()=>{active=false}},[page]);
 return blacklistEditable;
}
