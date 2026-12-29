import {chapters} from '../compositions/chapters.mjs';

export const videos=['tutorial','store'];
export const titlePath=(video,kind)=>'video/'+video+'-'+kind+'.png';
export const chapterPath=asset=>'video/'+asset.file+'.png';

export const videoPaths=[
  ...videos.flatMap(video=>['opening','closing'].map(kind=>titlePath(video,kind))),
  ...chapters.map(chapterPath)
];
