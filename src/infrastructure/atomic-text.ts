import {mkdir,writeFile,rename} from 'node:fs/promises';
import {dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
export async function atomicText(path:string,content:string){
 await mkdir(dirname(path),{recursive:true,mode:0o700});
 const tmp=path+'.'+randomUUID()+'.tmp';await writeFile(tmp,content,{mode:0o600});await rename(tmp,path);
}
