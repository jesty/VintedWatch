export type CommentPolicy={disabled:boolean;anonymousBlocked:boolean};
export const commentPolicy=(v:unknown):CommentPolicy=>{const p=v as Partial<CommentPolicy>|null|undefined;return {disabled:p?.disabled===true,anonymousBlocked:p?.anonymousBlocked===true}};
export function effectiveCommentPolicy(global:unknown,individual:unknown):CommentPolicy{const a=commentPolicy(global),b=commentPolicy(individual);return {disabled:a.disabled||b.disabled,anonymousBlocked:a.anonymousBlocked||b.anonymousBlocked}}
export function enforceCommentPolicy(policy:CommentPolicy,anonymous:boolean){if(policy.disabled)throw Error('Comments disabled');if(anonymous&&policy.anonymousBlocked)throw Error('Anonymous comments blocked')}
