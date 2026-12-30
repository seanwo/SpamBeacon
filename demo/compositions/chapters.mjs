const tutorial=[
  ['accounts','Accounts and API keys'],
  ['setup','Setting up SpamBeacon'],
  ['methods','Three ways to add emails'],
  ['gmail','Capturing spam from Gmail'],
  ['outlook','Capturing spam from Outlook'],
  ['yahoo','Capturing spam from Yahoo Mail'],
  ['paste','Copying and pasting the original email source'],
  ['proton','Importing a saved email from Proton Mail'],
  ['batch','Reporting multiple emails at once'],
  ['results','Reviewing your results'],
  ['spamcop','Reporting through SpamCop'],
  ['responsible','Reporting responsibly']
];

const information={
  accounts:[
    ['Spamhaus','Free account and API key','Required'],
    ['Spam.org','Free account and API key','Optional'],
    ['SpamCop','Free account','Optional']
  ],
  methods:[
    ['Capture','Gmail, Outlook, and Yahoo Mail'],
    ['Paste source','Copy and paste the original email source'],
    ['Import .eml','Choose a saved email']
  ],
  responsible:[
    ['Each report includes the complete original email.'],
    ['Spam.org may share it with the sender and make the subject public.'],
    ['Skip sensitive emails.']
  ]
};

const overlays=[
  ['gmail','Capture from Gmail.'],
  ['outlook','Capture from Outlook.'],
  ['yahoo','Capture from Yahoo Mail.'],
  ['proton','Import a saved email.'],
  ['paste','Copy and paste the original email source.'],
  ['batch','Report multiple emails at once.'],
  ['results','Nice Work!']
];

const number=n=>String(n).padStart(2,'0');
export const chapters=[
  ...tutorial.map(([id,title],i)=>({file:'tutorial/'+number(i+1)+'-'+id,title,chapter:number(i+1),rows:information[id]})),
  {file:'store/03-methods',title:'Report spam your way.'},
  ...overlays.map(([id,title],i)=>({file:'store/'+number(i+4)+'-'+id,title,overlay:true,star:id==='results'}))
];

// Runs in the local composition page. Keep the text separate from the layout.
export function renderChapter({title,chapter,overlay,star,rows=[]}){
  const main=document.querySelector('main');
  const card=document.querySelector('.card');
  const caption=document.querySelector('.caption');
  main.className=overlay?'sb-art overlay':'sb-art sb-title-card';
  card.hidden=!!overlay;
  caption.hidden=!overlay;
  caption.querySelector('svg').toggleAttribute('hidden',!star);
  const label=card.querySelector('.number');
  label.hidden=!chapter;
  label.textContent=chapter?'Chapter '+chapter:'';
  const heading=(overlay?caption:card).querySelector('h1');
  heading.textContent=title;
  const details=card.querySelector('.details');
  details.hidden=!rows.length;
  details.replaceChildren();
  for(const row of rows){
    const line=document.createElement('div');
    for(const text of row){
      const cell=document.createElement('span');
      cell.textContent=text;
      line.append(cell);
    }
    details.append(line);
  }
  if(rows.length){
    const bounds=card.getBoundingClientRect();
    if(bounds.top<108 || bounds.bottom>972 || bounds.left<192 || bounds.right>1728 ||
       details.scrollWidth>details.clientWidth)return false;
  }
  const box=heading.getBoundingClientRect();
  const inset=overlay?96:192;
  return box.width>0 && box.left>=inset && box.right<=1920-inset && box.top>=108 && box.bottom<=972 &&
    box.height<=parseFloat(getComputedStyle(heading).lineHeight)*2+1;
}
