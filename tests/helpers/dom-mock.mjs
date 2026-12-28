import assert from 'node:assert/strict';
import fs from 'node:fs';

export const html=fs.readFileSync(new URL('../../extension/report.html',import.meta.url),'utf8');

class Element{
  value=''; checked=false; className=''; attributes={};
  parentElement=null; childNodes=[];
  get children(){return this.childNodes.filter(node=>typeof node!=='string')}
  get textContent(){return this.childNodes.map(node=>typeof node==='string'?node:node.textContent).join('')}
  set textContent(value){this.replaceChildren();if(value!=null&&value!=='')this.append(String(value))}
  classList={
    contains:name=>this.className.split(/\s+/).includes(name),
    toggle:(name,force)=>{
      const classes=new Set(this.className.split(/\s+/).filter(Boolean));
      const enabled=force===undefined?!classes.has(name):!!force;
      if(enabled)classes.add(name);
      else classes.delete(name);
      this.className=[...classes].join(' ');
      return enabled;
    }
  };
  style={};scrollTop=0;offsetTop=0;
  removeAttribute(k){delete this.attributes[k]}
  getBoundingClientRect(){return {left:20,width:16,top:50,bottom:66}}
  contains(target){return target===this||this.children.some(c=>c.contains(target))}
  attach(node){
    if(typeof node==='string')return node;
    node.remove();
    node.parentElement=this;
    return node;
  }
  append(node){this.childNodes.push(this.attach(node))}
  prepend(node){this.childNodes.unshift(this.attach(node))}
  remove(){
    if(!this.parentElement)return;
    const siblings=this.parentElement.childNodes;
    siblings.splice(siblings.indexOf(this),1);
    this.parentElement=null;
  }
  replaceChildren(...nodes){
    for(const child of this.children)child.parentElement=null;
    this.childNodes=[];
    for(const node of nodes)this.append(node);
  }
  click(){if(!this.disabled)return this.onclick()}
  validationMessage='';
  setCustomValidity(message){this.validationMessage=message}
  reportValidity(){
    if(this.validationMessage)this.focus();
    return !this.validationMessage;
  }
  focus(){
    if(this.disabled)return;
    for(let node=this;node;node=node.parentElement)if(node.hidden)return;
    global.document.activeElement=this;
    global.document.focusListeners.forEach(listener=>listener({target:this}));
  }
  scrollIntoView(options){this.scrollOptions=options}
  setAttribute(k,v){this.attributes[k]=v}
  showModal(){this.open=true}
  close(value){this.returnValue=value;this.open=false;this.onclose?.()}
}
// Keep the hierarchy between controls with IDs so a hidden view also hides
// its descendants. Only the bundled markup is used, never message content.
function indexControls(){
  const controls=[],parents=[];
  for(const [markup,closing,tag] of html.matchAll(/<(\/?)(\w+)\b[^>]*>/g)){
    if(closing){parents.pop();continue}
    const id=markup.match(/\sid="(\w+)"/)?.[1];
    const parent=parents.at(-1);
    if(id)controls.push({id,parent,tag,className:markup.match(/\sclass="([^"]*)"/)?.[1]||'',
      hidden:/\shidden\b/.test(markup),disabled:/\sdisabled\b/.test(markup)});
    if(!/\/>$/.test(markup)&&!['meta','link','br','hr','img','input'].includes(tag))parents.push(id||parent);
  }
  return controls;
}
const controls=indexControls();
function windowElements(){
  const els={};
  for(const {id,parent,...attrs} of controls){
    const element=els[id]=Object.assign(new Element(),attrs);
    if(parent)els[parent].append(element);
  }
  return els;
}

export function installDocument(hash){
  global.innerWidth=520;
  global.innerHeight=743;
  const els=windowElements();
  const help=html.split('id="help"')[1].split('</section>')[0];
  const providers=Array.from(help.matchAll(/<details\b[^>]*>/g),([tag])=>
    Object.assign(new Element(),{open:/\sopen\b/.test(tag)}));
  els.help.querySelectorAll=selector=>{
    assert.equal(selector,'details');
    return providers;
  };
  for(const id of ['privacy','orgDisclosure','sensitiveMail','confirmTitle','confirmSend']){
    els[id].textContent=html.match(new RegExp('id="'+id+'"[^>]*>([^<]+)'))[1];
  }
  global.document={
    focusListeners:new Set(),
    addEventListener(type,listener){
      assert.equal(type,'focusin');
      this.focusListeners.add(listener);
    },
    createElementNS:(_,tag)=>Object.assign(new Element(),{tag}),
    getElementById:k=>els[k],
    createElement(tag){
      const el=Object.assign(new Element(),{tag});
      Object.defineProperty(el,'id',{
        get(){return this.attributes.id},
        set(id){
          assert.ok(!els[id],'Duplicate id: '+id);
          this.attributes.id=id;
          els[id]=this;
        }
      });
      return el;
    }
  };
  global.history={replaceState(){}};
  global.location={hash,pathname:'/report.html'};
  return els;
}

export function find(el,predicate){
  if(predicate(el))return el;
  for(const child of el.children){
    const match=find(child,predicate);
    if(match)return match;
  }
}
