type Publication={type?:'post'|'story';id:string};
type FeedKind='user'|'rss'|'bluesky'|'auction';
/** Personal publications have exclusive placement. External feed previews retain their existing behavior. */
export function storyItems<I extends Publication>(kind:FeedKind,items:I[]):I[]{return kind==='user'?items.filter(item=>item.type==='story'):items.slice(0,3)}
export function timelineItems<I extends Publication>(kind:FeedKind,items:I[]):I[]{return kind==='user'?items.filter(item=>item.type!=='story'):items}
export function profilePublications<I extends Publication>(items:I[],tab:'post'|'story'):I[]{return items.filter(item=>tab==='story'?item.type==='story':item.type!=='story')}
