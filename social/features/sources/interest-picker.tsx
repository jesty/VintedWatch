import React,{useEffect,useRef,useState} from 'react';
import type {Priority} from '../../../src/shared/feed-algorithm';
import {t} from '../../shared/i18n';
const interestOptions:{value:Priority;symbol:string;label:string}[]=[{value:'high',symbol:'↑',label:'High interest'},{value:'normal',symbol:'＝',label:'Medium interest'},{value:'low',symbol:'↓',label:'Low interest'}];
export function InterestPicker({value,name,disabled,onChange}:{value:Priority;name:string;disabled:boolean;onChange:(value:Priority)=>void}){
 const [open,setOpen]=useState(false);
 const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const selected=interestOptions.find(option=>option.value===value)||interestOptions[1];
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false)};document.addEventListener('pointerdown',outside);return ()=>document.removeEventListener('pointerdown',outside)},[open]);
 useEffect(()=>{if(disabled)setOpen(false)},[disabled]);
 return <div className="sw-interest-picker" ref={root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOpen(false)}} onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();setOpen(false);trigger.current?.focus()}}}>
 <button ref={trigger} type="button" className="sw-interest-trigger" aria-label={t(selected.label)+' · '+name} title={t(selected.label)} aria-expanded={open} disabled={disabled} onClick={()=>setOpen(!open)}>{selected.symbol}</button>
 {open&&<div className="sw-interest-menu" role="group" aria-label={t('Priority')}>{interestOptions.map(option=><button key={option.value} type="button" aria-pressed={option.value===value} disabled={disabled} onClick={()=>{setOpen(false);trigger.current?.focus();if(option.value!==value)onChange(option.value)}}><span aria-hidden="true">{option.symbol}</span> {t(option.label)}{option.value===value&&<span className="sw-interest-check" aria-hidden="true">✓</span>}</button>)}</div>}
 </div>
}
