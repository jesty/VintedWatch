import React from 'react';
import {ShareDialog} from '../features/sharing/share-dialog';
import {ShareToChat} from '../messages';
import {api} from '../api/client';
import {t} from '../shared/i18n';
import type {SharePost} from '../../src/shared/post-share';
type Props={sharePost:SharePost|null;chatShare:SharePost|null;messagingAvailable:boolean;familyOnly:boolean;closeShare:()=>void;closeChat:()=>void;create:(post:SharePost,kind:'post'|'story')=>void;shareToChat:(post:SharePost)=>void;onSent:(peer:string)=>void};
export function SharingOverlays({sharePost,chatShare,messagingAvailable,familyOnly,closeShare,closeChat,create,shareToChat,onSent}:Props){
 return <>{sharePost&&<ShareDialog post={sharePost} close={closeShare} onCreate={kind=>create(sharePost,kind)} onChat={messagingAvailable?()=>shareToChat(sharePost):undefined}/>}
  {chatShare&&<ShareToChat post={chatShare} api={api} t={t} familyOnly={familyOnly} close={closeChat} onSent={onSent}/>}</>;
}
