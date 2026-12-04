export const publicBase=()=>new URL((process.env.PUBLIC_URL||'http://localhost:3000').replace(/\/$/,''));
export const baseUrl=(id:string)=>new URL('/social/u/'+id.slice(2)+'/',publicBase()).href;
