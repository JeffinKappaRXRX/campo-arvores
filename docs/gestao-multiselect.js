'use strict';

const GestaoMulti = (() => {
 const collator=new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'});
 const searchKey=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 const selected=select=>[...select.selectedOptions].map(option=>option.value).filter(Boolean);
 const controls=new WeakMap();
 let bound=false;
 const VISIBLE=300;
 function mount(select,label,emptyLabel='Todos') {
  if(controls.has(select))return controls.get(select);
  if(!bound){
   document.addEventListener('click',e=>document.querySelectorAll('details.gestao-multi[open]').forEach(menu=>{
    if(!menu.contains(e.target))menu.open=false;
   }));
   bound=true;
  }
  select.multiple=true;
  select.hidden=true;
  const menu=document.createElement('details');
  menu.className='msel gestao-multi';
  menu.innerHTML='<summary>Todos</summary><div class="msel-pop"><input type="search" placeholder="Buscar" autocomplete="off"><div class="msel-acoes"><button type="button" data-all>Marcar visíveis</button><button type="button" data-clear>Limpar</button></div><div class="msel-lista"></div></div>';
  const container=select.parentElement;
  if(container?.tagName==='LABEL'){
   const wrapper=document.createElement('div'), caption=document.createElement('span');
   wrapper.className='msel-campo gestao-multi-field';
   wrapper.dataset.filter=select.id||select.name;
   caption.textContent=label;
   container.replaceWith(wrapper);wrapper.append(caption,select,menu);
  }else select.after(menu);
  const title=menu.querySelector('summary'), query=menu.querySelector('input'), list=menu.querySelector('.msel-lista');
  query.setAttribute('aria-label','Buscar em '+label);
  // As caixinhas são montadas ao abrir o menu, no máximo VISIBLE por vez: listas de milhares de chaves não pesam na página.
  let entries=[],captionOf=new Map(),token=null;
  const matching=()=>{const text=searchKey(query.value.trim());return text?entries.filter(entry=>(entry.key??=searchKey(entry.caption)).includes(text)):entries;};
  function filter(){
   if(!menu.open){list.replaceChildren();return;}
   const marked=new Set(selected(select)),found=matching(),checks=document.createDocumentFragment();
   const shown=found.length>VISIBLE?[...found.filter(entry=>marked.has(entry.value)),...found.filter(entry=>!marked.has(entry.value))].slice(0,VISIBLE):found;
   for(const {value,caption} of shown){
    const item=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span');
    input.type='checkbox';input.value=value;input.checked=marked.has(value);text.textContent=caption;
    item.append(input,text);checks.append(item);
   }
   if(found.length>shown.length){const more=document.createElement('small');more.textContent='Mais '+(found.length-shown.length).toLocaleString('pt-BR')+' opções: digite para encontrar.';checks.append(more);}
   list.replaceChildren(checks);
  }
  function paint(){
   const values=selected(select);
   title.textContent=values.length===0?emptyLabel:values.length===1?captionOf.get(values[0])??values[0]:values.length+' selecionados';
   const marked=new Set(values);
   for(const input of list.querySelectorAll('input'))input.checked=marked.has(input.value);
  }
  function changed(){
   paint();
   select.dispatchEvent(new Event('change',{bubbles:true}));
  }
  list.addEventListener('change',event=>{
   event.stopPropagation();
   const option=[...select.options].find(x=>x.value===event.target.value);
   if(option){option.selected=event.target.checked;changed();}
  });
  menu.querySelector('[data-all]').onclick=()=>{
   const shown=new Set(matching().map(entry=>entry.value));
   for(const option of select.options)if(shown.has(option.value))option.selected=true;
   changed();
  };
  menu.querySelector('[data-clear]').onclick=()=>{for(const option of select.options)option.selected=false;changed();};
  query.oninput=filter;
  menu.addEventListener('keydown',event=>{if(event.key==='Escape'){menu.open=false;title.focus();event.stopPropagation();}});
  menu.addEventListener('toggle',()=>{
   if(!menu.open){query.value='';list.replaceChildren();return;}
   filter();
   const pop=menu.querySelector('.msel-pop'); pop.classList.remove('align-end');
   if(pop.getBoundingClientRect().right>window.innerWidth-12)pop.classList.add('align-end');
   // Lista curta (ex.: T1 a T4) dispensa a busca; no painel do mapa, rola o painel até a lista aparecer inteira.
   query.hidden=entries.length<=8;
   const box=menu.closest('.map-popover');
   if(box){
    const area=box.getBoundingClientRect(),falta=pop.getBoundingClientRect().bottom-area.bottom+10;
    if(falta>0)box.scrollTop+=Math.min(falta,Math.max(0,menu.getBoundingClientRect().top-area.top-10));
   }
   if(!query.hidden)query.focus({preventScroll:true});
  });
  select.addEventListener('change',paint);
  const control={set(pairs,values=selected(select)){
   const next=JSON.stringify(pairs);
   if(token!==next){
    token=next;entries=[];captionOf=new Map();
    const options=document.createDocumentFragment();
    options.append(new Option('Todos',''));
    const seen=new Set(values);
    for(const [value,caption] of pairs){
     if(!value)continue;
     options.append(new Option(caption,value,false,seen.has(String(value))));
     entries.push({value:String(value),caption:String(caption)});captionOf.set(String(value),String(caption));
    }
    select.replaceChildren(options);filter();
   }else{
    const wanted=new Set(values.map(String));
    for(const option of select.options)option.selected=wanted.has(option.value);
   }
   menu.hidden=select.disabled;
   paint();
  }};
  controls.set(select,control);
  control.set([...select.options].filter(x=>x.value).map(x=>[x.value,x.textContent]));
  return control;
 }
 const pairs=values=>[...new Set(values.filter(Boolean).map(String))].sort(collator.compare).map(value=>[value,value]);
 return {mount,selected,pairs};
})();
