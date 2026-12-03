import test from 'node:test';
import assert from 'node:assert/strict';
import {youtubeEmbed,storyEmbed} from './story-embed.js';
test('story embeds validate YouTube IDs and provider origins',()=>{
 assert.equal(youtubeEmbed('https://www.youtube.com/watch?v=abcdefghijk'),'https://www.youtube.com/embed/abcdefghijk');
 assert.equal(youtubeEmbed('https://youtu.be/abcdefghijk'),'https://www.youtube.com/embed/abcdefghijk');
 assert.equal(youtubeEmbed('https://www.youtube.com/shorts/abcdefghijk'),'https://www.youtube.com/embed/abcdefghijk');
 assert.equal(youtubeEmbed('https://youtube.com.evil.example/watch?v=abcdefghijk'),null);
 assert.equal(youtubeEmbed('https://user@youtube.com/watch?v=abcdefghijk'),null);
 assert.equal(storyEmbed('https://example.org/article'),null);
 assert.equal(storyEmbed('https://example.org/w/abc',undefined,'https://evil.example/videos/embed/1234567890123456789012'),null);
 assert.equal(storyEmbed('https://example.org/w/abc',undefined,'https://example.org/videos/embed/1234567890123456789012')?.kind,'peertube');
});
