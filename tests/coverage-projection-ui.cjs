const assert=require('node:assert/strict');
const {chromium}=require('playwright');

let browser;
(async()=>{
 browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{})});
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{window.CAMPO_CONFIG={apiBase:'https://mapeamento-arvores.pages.dev'};});
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  let data={};
  if(path==='/api/auth/status')data={admin:true,authenticated:true,user:{name:'Teste visual'}};
  else if(path==='/api/control/data')data={summary:{count:15000,individual:15000,grouped:0,measured:0,mean:null,median:null,poda:0,identification:0,missing:0,photos:0},daily:[],inspectors:[],feeders:[],positions:[],records:[],page:0,pages:1,total:15000,options:{inspectors:[],feeders:[]},map:{points:[],count:0},bounds:null,archive:{available:true},sources:{drive:15000,shared:15000},generatedAt:'2026-12-15T12:00:00Z'};
  else if(path==='/api/control/revision')data={revision:'test'};
  else if(path==='/api/admin/audit')data={summary:{},users:[],events:[],nextOffset:null};
  else if(path==='/api/admin/presence')data={sessions:[]};
  else if(path==='/api/shared/admin/deletions')data={requests:[]};
  else if(path==='/api/admin/users')data={users:[]};
  else if(path==='/api/admin/gerencial/equipes')data={teams:[],members:[]};
  else if(path==='/api/admin/gerencial/inspetores')data={accounts:[{id:'luc',name:'Lucivaldo'},{id:'her',name:'Herlen'},{id:'ana',name:'Ana Técnica'},{id:'joao',name:'João Técnico'}],enabled:[{id:'luc'},{id:'her'},{id:'ana'}]};
  else if(path==='/api/routes')data={routes:[],visits:[],returns:[]};
  else if(path==='/api/vera/progress')data={history:{},sgm:{},manual:[]};
  await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('http://127.0.0.1:8766/gestao.html#coverageProjection',{waitUntil:'networkidle'});
 await page.waitForTimeout(1200);
 const header=await page.locator('#headerTreeTotal strong').innerText();
 if(header!=='15.000')throw Error('contador do cabeçalho não carregou: '+JSON.stringify({header,errors,auth:await page.locator('#authStatus').innerText()}));
 await page.evaluate(()=>{
  document.getElementById('workspace').hidden=false;
  document.getElementById('coverageStart').value='2026-12-15';
  const span=(id,metres,section)=>({id,metres,section,locality:'Rio Branco',line:[[0,0],[.01,.01]]});
  const visit=(id,routeId,day,startHour,endHour,spanId)=>({id,routeId,day,startedAt:`${day}T${String(startHour).padStart(2,'0')}:00:00Z`,endedAt:`${day}T${String(endHour).padStart(2,'0')}:00:00Z`,ranges:[{spanId,start:0,end:CampoRoutes.FULL}]});
  CampoCoverageProjection.update({
   snapshot:{routes:[
    {id:'luc-1',assignee:'luc',operator:'Lucivaldo',spans:[span('L1',10000,'1'),span('L2',6000,'2')]},
    {id:'her-1',assignee:'her',operator:'Herlen',spans:[span('H1',8000,'1'),span('H2',4000,'2')]},
   ],visits:[
    visit('lv1','luc-1','2026-12-01',8,16,'L1'),visit('lv2','luc-1','2026-12-02',8,12,'L2'),
    visit('hv1','her-1','2026-12-01',8,16,'H1'),visit('hv2','her-1','2026-12-02',8,12,'H2'),
    {id:'hist-2025',routeId:'sem-rota',day:'2025-12-01',startedAt:'2025-12-01T08:00:00Z',endedAt:'2025-12-01T09:00:00Z',ranges:[]},
   ]},
   coverage:[
    {municipality:'Rio Branco',section:'1',total:100000,done:20000,spans:100},
    {municipality:'Rio Branco',section:'2',total:50000,done:10000,spans:50},
    {municipality:'Sena Madureira',section:'1',total:200000,done:0,spans:200},
    {municipality:'Cruzeiro do Sul',section:'1',total:300000,done:0,spans:300},
   ]
  });
  const choose=(id,values)=>{const field=document.getElementById(id),wanted=new Set(values);for(const option of field.options)option.selected=wanted.has(option.value);field.dispatchEvent(new Event('change',{bubbles:true}));};
  choose('coveragePole',['Rio Branco']);choose('coverageMunicipality',['Rio Branco']);
 });
 const text=await page.locator('#coverageProjection').innerText();
 assert.match(text,/Lucivaldo/);assert.match(text,/Herlen/);assert.match(text,/14,00 km\/dia/);assert.match(text,/25\/12\/2026/);
 assert.equal(await page.locator('#coverageInspectors option:checked').count(),2);
 assert.equal(await page.locator('#coverageInspectors option').count(),5,'todos + quatro profissionais');
 assert.equal(await page.locator('#coveragePole option').count(),3,'todos + dois polos');
 assert.equal(await page.locator('#coverageMunicipality option').count(),3,'todos + duas cidades do polo Rio Branco');
 assert.equal(await page.locator('#coverageYears option').count(),3,'global + 2025 e 2026');
 assert.equal(await page.locator('#coverageSectionFilter option:checked').count(),2,'T1 e T2 selecionados');
 assert.match(await page.locator('.gestao-multi-field[data-filter="coverageYears"] summary').innerText(),/Global/);
 await page.evaluate(()=>{const choose=(id,values)=>{const field=document.getElementById(id),wanted=new Set(values);for(const option of field.options)option.selected=wanted.has(option.value);field.dispatchEvent(new Event('change',{bubbles:true}));};choose('coveragePole',['Rio Branco','Cruzeiro do Sul']);choose('coverageMunicipality',['Rio Branco','Sena Madureira']);choose('coverageYears',['2025','2026']);});
 assert.equal(await page.locator('#coveragePole option:checked').count(),2,'dois polos simultâneos');
 assert.equal(await page.locator('#coverageMunicipality option:checked').count(),2,'duas cidades simultâneas');
 assert.equal(await page.locator('#coverageYears option:checked').count(),2,'dois anos simultâneos');
 assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('[id]')].map(node=>node.id).filter((id,index,all)=>all.indexOf(id)!==index)),[],'não pode haver IDs duplicados na tela');
 assert.equal(await page.locator('#headerTreeTotal').innerText(),'15.000\nárvores cadastradas');
 assert.equal(await page.locator('nav a[href="#coverageProjection"]').count(),1);
 assert.deepEqual(errors.filter(message=>/CoverageProjection|coverageProjection/.test(message)),[]);
 await browser.close();
 console.log('PASS projection UI: aba, filtros Lucivaldo/Herlen, capacidade conjunta, data final e contador no cabeçalho.');
})().catch(async error=>{if(browser)await browser.close().catch(()=>{});console.error(error);process.exitCode=1;});
