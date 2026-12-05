import {useState} from 'react';
import type {SocialState} from '../../model/types';
import {commentPolicy,type CommentPolicy} from '../../../src/shared/comment-policy';
import {profilePublications} from '../../../src/shared/publication-placement';
export function useProfileDraft(state:SocialState|null){
 const [nick,setNick]=useState(''),[bio,setBio]=useState(''),[homepage,setHomepage]=useState('');
 const [editingProfile,setEditingProfile]=useState(false);
 const [profileCommentDraft,setProfileCommentDraft]=useState<CommentPolicy>(()=>commentPolicy(undefined));
 const [publicationTab,setPublicationTab]=useState<'post'|'story'>('post');
 const myPublications=profilePublications(state?.posts||[],publicationTab);
 return {nick,setNick,bio,setBio,homepage,setHomepage,editingProfile,setEditingProfile,profileCommentDraft,setProfileCommentDraft,publicationTab,setPublicationTab,myPublications};
}
