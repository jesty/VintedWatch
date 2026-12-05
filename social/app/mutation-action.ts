export function mutationAction({working,setWorking,setError,reload}:{working:boolean;setWorking:(v:boolean)=>void;setError:(v:string)=>void;reload:()=>Promise<unknown>}){
 const doAction=async(fn:()=>Promise<unknown>)=>{if(working)return;setWorking(true);setError('');try{await fn();await reload()}catch(e){setError((e as Error).message)}finally{setWorking(false)}};
 return doAction;
}
