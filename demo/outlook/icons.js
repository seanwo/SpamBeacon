'use strict';
const paths={
  search:'M16 16l6 6M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  lines:'M2 5h20M2 12h20M2 19h20',
  mail:'M2 5h20v14H2zM2 6l10 7L22 6',
  inbox:'M3 4h18v16H3zM3 14h6l1 2h4l1-2h6',
  folder:'M2 20V4h7l2 3h11v13zM2 9h20',
  junk:'M12 20H2V4h7l2 3h11v5M2 9h20M23 17a5 5 0 1 1-10 0 5 5 0 1 1 10 0M15 20l6-6',
  people:'M15 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 14q7-5 14 0v3q-7 9-14 0zM3 5q-5 6 3 6M21 5q5 6-3 6',
  calendar:'M3 5h18v16H3zM3 10h18M7 3v4M17 3v4M7 15h3M14 15h3',
  new:'M22 1L10 13M15 3H2v19h19V9',
  send:'M2 2l20 10L2 22l3-10zM5 12h10',
  delete:'M2 5h20M5 5l1 17h12l1-17M9 5V2h6v3M10 9v9M14 9v9',
  archive:'M2 3h20v5H2zM4 8v13h16V8M9 12h6',
  shield:'M12 1q4 4 10 4v7q0 6-10 11Q2 18 2 12V5q6 0 10-4zM12 7v6M12 16v1',
  reply:'M3 10h10q9 0 9 10M9 4l-6 6 6 6',
  forward:'M21 10H11q-9 0-9 10M15 4l6 6-6 6',
  flag:'M3 23V2h18l-5 7 5 7H3',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 5v7h5',
  print:'M6 7V2h12v5M6 18H2V7h20v11h-4M6 13h12v9H6z',
  note:'M3 3h18v11l-7 7H3zM14 21v-7h7',
  tag:'M1 14L14 1h8v8L9 22zM18 5h-1v1h1z',
  bell:'M3 18h18l-2-4V9a7 7 0 1 0-14 0v5zM10 21h4',
  apps:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  star:'M12 1l3 7 8 1-6 6 2 7-7-4-7 4 2-7-6-6 8-1z',
  book:'M12 5Q7 2 2 4v15q5-2 10 1 5-3 10-1V4Q17 2 12 5v15',
  download:'M12 2v14M6 10l6 6 6-6M3 17v4h18v-4',
  source:'M8 6l-6 6 6 6M16 6l6 6-6 6M14 3l-4 18'
};
function icon(key){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(ns,'path');
  path.setAttribute('d',paths[key]);
  svg.append(path);
  return svg;
}
for(const el of document.querySelectorAll('[data-icon]'))el.prepend(icon(el.dataset.icon));
const groups=[
  ['New',['new','New']],
  ['Report',['junk','Not junk'],['shield','Report phishing']],
  ['Delete',['delete','Delete'],['archive','Archive']],
  ['Respond',['reply','Reply']],
  ['Move',['folder','Move'],['mail','Rules']],
  ['Quick steps',['lines','Quick steps']],
  ['Tags',['mail','Read / Unread'],['tag','Categorize'],['flag','Flag'],['clock','Snooze']],
  ['Print',['print','Print']],['Add-ins',['apps','More apps']],
  ['Find',['people','Discover groups']],['Undo',['reply','Undo']]
];
function renderRibbon(junk){
  const ribbon=document.querySelector('#ribbon');
  ribbon.replaceChildren();
  for(const [name,...items] of groups){
    const group=document.createElement('div');
    for(const [key,text] of items){
      const item=document.createElement('span');
      const label=!junk&&text==='Not junk'?'Report junk':!junk&&text==='Read / Unread'?'Mark all as read':text;
      item.append(icon(key),label);
      group.append(item);
    }
    const caption=document.createElement('small');
    caption.textContent=name;
    group.append(caption);
    ribbon.append(group);
  }
}
