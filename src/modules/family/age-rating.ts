export function ageAt(birthDate:string,now=new Date()):number{
 const [y,m,d]=birthDate.split('-').map(Number);
 return now.getUTCFullYear()-y-(now.getUTCMonth()+1<m||now.getUTCMonth()+1===m&&now.getUTCDate()<d?1:0);
}
export function validateBirthDate(value:unknown,now=new Date()):string{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('Valid date of birth required');
 const date=new Date(value+'T00:00:00Z');
 if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value||value>now.toISOString().slice(0,10)||ageAt(value,now)>120)throw Error('Invalid date of birth');
 return value;
}
export function ageAllowed(age:number,item:{ageRating?:number|null}){return item.ageRating==null||([13,16,18].includes(item.ageRating)&&age>=item.ageRating)}
