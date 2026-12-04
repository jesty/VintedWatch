import {t} from '../../shared/i18n.js';
export const uploadError=(message:string):string=>{
 if(/Input image exceeds pixel limit|pixel limit|image too large|invalid image dimensions|Photo resolution exceeds/i.test(message))
  return t('This photo has an unusually high resolution. Please try taking it again or choosing a smaller image.');
 if(/exceeds 15 MB|exceeds size limit/i.test(message))return t('Photo or video exceeds 15 MB. Choose a smaller file.');
 if(/unsupported media type|invalid video data/i.test(message))return t('This photo or video format is not supported.');
 if(/image encoding failed|canvas is unavailable|could not be processed/i.test(message))return t('The photo could not be processed. Please choose another one.');
 return message;
};
