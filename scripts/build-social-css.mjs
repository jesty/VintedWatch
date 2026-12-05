import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const web=new URL('../web/',import.meta.url);
const files=[
  "styles/01-foundation.css",
  "styles/02-creation-controls.css",
  "styles/03-source-profile-controls.css",
  "styles/04-photo-editor.css",
  "styles/05-theme.css",
  "styles/06-qr-passkeys.css",
  "styles/07-sharing-links.css",
  "styles/08-devices.css",
  "styles/09-publication-composer.css",
  "styles/10-publication-labels.css",
  "styles/11-story-interactions.css",
  "styles/12-menu-source-controls.css",
  "styles/13-public-profiles-and-detail.css",
  "styles/14-messaging.css",
  "styles/15-header-filter.css"
];
export async function assembleSocialCss(){return (await Promise.all(files.map(file=>readFile(new URL(file,web),'utf8')))).join('')}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await writeFile(new URL('social.css',web),await assembleSocialCss());
