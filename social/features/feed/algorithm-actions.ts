import {api} from '../../api/client';
import type {FeedAlgorithm,Priority} from '../../../src/shared/feed-algorithm';
export function algorithmActions(algorithm:FeedAlgorithm,doAction:(fn:()=>Promise<unknown>)=>Promise<void>){
 const saveAlgorithm=(next:FeedAlgorithm)=>void doAction(()=>api('algorithm','PUT',next));
 const updateAlgorithm=(patch:Partial<FeedAlgorithm>)=>saveAlgorithm({...algorithm,...patch});
 const setPriority=(slug:string,value:Priority)=>{const priorities={...algorithm.priorities};if(value==='normal')delete priorities[slug];else priorities[slug]=value;updateAlgorithm({priorities})};

 return {saveAlgorithm,updateAlgorithm,setPriority};
}
