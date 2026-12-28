/* Only reader notes and highlights live in this opt-in archive. Never upload the reference database. */
(()=>{
 'use strict';
 if(!['https:','http:'].includes(location.protocol)||!window.isSecureContext||window.self!==window.top)return;
 const prefix='quant:notebook:v1:', branch='study-notes', path='notebook.json', short=/^[a-z0-9-]{1,64}$/i,
 ownerName=/^[a-z\d][a-z\d-]{0,38}\/[a-z\d_.-]{1,100}$/i, repoKey=prefix+'repo',
 enc=new TextEncoder(),digest=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join(''),
 commitId=/^[a-f0-9]{40}$/, photo=/^images\/[0-9a-f]{64}\.(?:png|jpg|jpeg|gif|webp|bmp|avif|x-png)$/,
 reader=id=>'quant-'+id+'-reading-studio', fail=t=>{throw Error(t)}, require=(b,t='笔记格式异常，已停止合并。')=>{if(!b)fail(t)};
 const $=id=>document.getElementById('ns-'+id), key='quant-notebook-lock-v1', ticket=prefix+'ticket',vault=prefix+'session';
 let info=null, message='仅保存在本机', retry, busy=false, rerun=false, topBar='', retryDelay=12000, dialog, books;
 try{localStorage.getItem(repoKey)}catch{return}
 function open(name,create=true){
  return new Promise((resolve,reject)=>{
   const q=indexedDB.open(name,1);
   q.onupgradeneeded=()=>{if(!create){q.transaction.abort();return}q.result.createObjectStore('items',{keyPath:'key'})};
   q.onsuccess=()=>resolve(q.result);q.onerror=()=>!create&&q.error?.name==='AbortError'?resolve(null):reject(Error('本机笔记库无法读取，请先导出本机备份。'));
   q.onblocked=()=>reject(Error('请关闭旧版读本后重试。'))
  })
 }
 function tx(db,mode,body){
  return new Promise((resolve,reject)=>{
   const t=db.transaction('items',mode);let out;
   t.oncomplete=()=>resolve(out?.result);t.onabort=()=>reject(Error('笔记库保存失败，请检查剩余空间。'));out=body(t.objectStore('items'))
  })
 }
 async function seal(c,remember){
  const db=await open(key);
  try{
   const secret=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   const iv=crypto.getRandomValues(new Uint8Array(12)),id=crypto.randomUUID();
   const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},secret,enc.encode(JSON.stringify(c)));
   await tx(db,'readwrite',s=>{s.clear();s.put(remember?{key:id,secret,iv,data}:{key:id,secret})});
   localStorage.removeItem(ticket);sessionStorage.removeItem(ticket);sessionStorage.removeItem(vault);
   if(!remember)sessionStorage.setItem(vault,JSON.stringify([Array.from(iv),Array.from(new Uint8Array(data))]));
   (remember?localStorage:sessionStorage).setItem(ticket,id);localStorage.setItem(repoKey,c.repo);
  }finally{db.close()}
 }
 async function credentials(){
  const id=localStorage.getItem(ticket)||sessionStorage.getItem(ticket);if(!id)return null;
  const db=await open(key);
  try{
   const row=await tx(db,'readonly',s=>s.get(id));if(!row)return null;
   if(!row.data){const [iv,data]=JSON.parse(sessionStorage.getItem(vault));row.iv=new Uint8Array(iv);row.data=new Uint8Array(data)}
   const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv},row.secret,row.data);
   return JSON.parse(new TextDecoder().decode(bytes))
  }finally{db.close()}
 }
 async function forget(){
  clearTimeout(retry);const db=await open(key);
  try{await tx(db,'readwrite',s=>s.clear())}finally{db.close()}
  localStorage.removeItem(ticket);sessionStorage.removeItem(ticket);sessionStorage.removeItem(vault);info=null;topBar='';paint('已断开。两端已有的笔记仍保留。');form()
 }
 function media(s){
  require(typeof s==='string'&&s.startsWith('data:image/'));const i=s.indexOf(',');
  const ext=/^data:image\/(png|jpe?g|gif|webp|bmp|avif|x-png);base64$/i.exec(s.slice(0,i))?.[1]?.toLowerCase();
  require(ext&&i>0&&s.length>i+1);return [ext,s.slice(i+1)]
 }
 const asBytes=b64=>Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
 function check(k,v){
  const [id,p,uid]=k.split(':');require(books[id]&&/^R\d{4}:[mn]:[a-z0-9-]{1,64}$/i.test(k)&&v&&Number.isSafeInteger(v.t)&&v.t>0);
  if(v.deleted===true)return {t:v.t,deleted:true};
  const {u,t}=v,m=/^([1-9]\d*)([KEQ])([1-9]\d*)$/.exec(u);
  require(typeof u==='string'&&m&&Number(m[3])<=books[id][Number(m[1])-1]?.['KEQ'.indexOf(m[2])]&&uid===v.id,'发现未收录的题号。请更新网站后再同步。');
  const base={id:uid,u,t};
  if(p==='n'){
   const {text,ref,excerpt,pics}=v;
   require(typeof text==='string'&&typeof ref==='string'&&(!ref||short.test(ref))&&typeof excerpt==='string'&&Array.isArray(pics)&&pics.every(x=>typeof x==='string'&&photo.test(x)));
   return {...base,text,ref,excerpt,pics}
  }
  const {c,type}=v;require(Number.isInteger(c)&&c>=0&&c<4);
  if(type==='rect'){
   const {page,x,y,w,h}=v;require(Number.isInteger(page)&&page>0&&page<=books[id].at(-1)&&[x,y,w,h].every(a=>Number.isFinite(a)&&a>=0&&a<=1));
   return {...base,c,type,page,x,y,w,h}
  }
  require(type==='text'&&Array.isArray(v.parts)&&v.parts.length>0);
  return {...base,c,type,parts:v.parts.map(({i,a,b})=>{require([i,a,b].every(Number.isSafeInteger)&&i>=0&&a>=0&&b>a);return {i,a,b}})}
 }
 async function local(){
  const all=new Map(),images=new Map();
  const list=indexedDB.databases?new Set((await indexedDB.databases()).map(b=>b.name)):null;
  for(const id of Object.keys(books)){
   if(list&&!list.has(reader(id)))continue;
   const db=await open(reader(id),false);if(!db)continue;
   let rows;try{rows=await tx(db,'readonly',s=>s.getAll())}finally{db.close()}
   for(const {key:k,data} of rows){
    if(!/^(?:z:)?[nm]:/.test(k))continue;
    const full=id+':'+k.replace(/^z:/,''),v={...data};
    if(k.startsWith('n:'))v.pics=await Promise.all(v.pics.map(async s=>{
     const [ext,b64]=media(s),h=await digest(asBytes(b64)),f='images/'+h+'.'+ext;
     images.set(f,s);return f
    }));
    const r=check(full,v);if(!all.has(full)||r.t>=all.get(full).t)all.set(full,r)
   }
  }
  return {all,images}
 }
 function api(c){
  require(ownerName.test(c.repo)&&!c.repo.endsWith('/..')&&!c.repo.endsWith('/.')&&c.token,'请填写完整仓库名和令牌。');
  return async function call(route,body,method=body?'POST':'GET',may404=false){
   const url='https://api.github.com'+(route==='/user'?route:'/repos/'+c.repo+route);
   const response=await fetch(url,{method,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
    headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+c.token,...(body?{'Content-Type':'application/json'}:{})},
    signal:AbortSignal.timeout(90000),body:body?JSON.stringify(body):undefined});
   const code=response.status;
   if(may404&&code===404)return null;
   if([409,422].includes(code))throw Object.assign(Error('云端有变化或提交受限，保留本机内容，稍后重试。'),{conflict:true});
   if(!response.ok)fail(({401:'令牌失效，请断开后重新连接。',403:'请检查仓库 Contents 读写权限及 GitHub 请求额度。',404:'仓库或笔记分支不可读，请核对仓库名和授权范围。',413:'单个笔记附件过大，请先缩小图片。',429:'请求过多，请稍后再同步。'})[code]||'GitHub 暂不可用（'+code+'），已保留本机内容。');
   return response.json()
  }
 }
 async function secure(c,request){
  const repo=await request('');
  require(repo.private===true&&repo.visibility==='private'&&!repo.archived&&repo.permissions?.push===true&&repo.full_name.toLowerCase()===c.repo.toLowerCase()&&repo.default_branch!==branch,'只允许写入自己有写权限的私有仓库，请勿选择公开网站仓库。');
  require(!c.id||repo.id===c.id,'仓库身份发生变化，同步已停。');
  require((await request('/user')).id===repo.owner.id,'只能连接你本人名下的私有仓库。');c.id=repo.id;
 }
 const blob=async(call,sha)=>{
  require(commitId.test(sha));const obj=await call('/git/blobs/'+sha);
  require(obj.encoding==='base64'&&obj.sha===sha);return obj.content.replace(/\s/g,'')
 };
 async function pull(call){
  const head=await call('/git/ref/heads/'+branch,null,'GET',true);
  if(!head)return {all:new Map(),files:new Map()};
  const sha=head.object.sha;require(commitId.test(sha));
  const commit=await call('/git/commits/'+sha),base=commit.tree.sha;require(commitId.test(base));
  const ls=await call('/git/trees/'+base+'?recursive=1');
  require(!ls.truncated,'笔记分支过大，已停止写入。');
  const files=new Map(ls.tree.filter(f=>f.type==='blob').map(f=>[f.path,f.sha]));
  require(files.has(path),'已有同名分支且格式不同，请先检查 study-notes。');
  const index=JSON.parse(new TextDecoder().decode(asBytes(await blob(call,files.get(path)))));
  require(index.version===1&&index.rows&&typeof index.rows==='object'&&!Array.isArray(index.rows));
  const all=new Map(Object.entries(index.rows).map(([k,v])=>[k,check(k,v)]));
  return {all,files,base,sha}
 }

 async function push(call,rem,all,photos,images){
  const tree=[],put=(path,sha)=>tree.push({path,mode:'100644',type:'blob',sha});
  for(const f of photos){
   if(rem.files.has(f))continue;
   require(images.has(f),'附图缺失，已停止写入。');
   const data=media(images.get(f))[1];require(data.length<125000000,'单张附图超过容量限制，请先缩小图片。');
   const it=await call('/git/blobs',{content:data,encoding:'base64'});put(f,it.sha)
  }
  for(const f of rem.files.keys())if(photo.test(f)&&!photos.has(f))put(f,null);
  const content=JSON.stringify({version:1,rows:Object.fromEntries([...all].sort(([a],[b])=>a.localeCompare(b)))},null,2)+'\n';
  tree.push({path,mode:'100644',type:'blob',content});
  const t=await call('/git/trees',{base_tree:rem.base,tree});
  const commit=await call('/git/commits',{message:'Sync private study notes',tree:t.sha,parents:rem.sha?[rem.sha]:[]});
  require(commitId.test(commit.sha));
  if(rem.sha)await call('/git/refs/heads/'+branch,{sha:commit.sha,force:false},'PATCH');
  else await call('/git/refs',{ref:'refs/heads/'+branch,sha:commit.sha});
  return commit.sha
 }
 async function mergeLocal(changes,images){
  const ids=[];
  for(const [id,rows] of changes){
   const db=await open(reader(id));
   try{await tx(db,'readwrite',s=>{
    for(const [k,v] of rows){
     const a=s.get(k),b=s.get('z:'+k);
     b.onsuccess=()=>{
      const latest=Math.max(a.result?.data?.t||0,b.result?.data?.t||0);
      if(latest>v.t){rerun=true;return}
      if(v.deleted){s.delete(k);s.put({key:'z:'+k,data:v})}
      else{s.delete('z:'+k);s.put({key:k,data:v.pics?{...v,pics:v.pics.map(f=>images.get(f))}:v})}
     }
    }
   })}finally{db.close()}
   ids.push(id)
  }
  if(ids.length){notify(ids);broadcast?.postMessage(ids)}
 }
 function notify(ids){window.dispatchEvent(new CustomEvent('notebook-received',{detail:ids}))}
 const broadcast=window.BroadcastChannel?new BroadcastChannel(prefix):null;
 if(broadcast)broadcast.onmessage=e=>{if(Array.isArray(e.data))notify(e.data)};
 async function reconcile(c){
  const call=api(c);
  await secure(c,call);
  const rem=await pull(call);
  if(!rem.sha&&c.initialized)fail('找不到已连接的笔记分支，请检查仓库权限。');
  const {all,images}=await local(),changes=new Map();
  let dirty=!rem.sha,notes=0,marks=0,pics=0;
  for(const [k,v] of rem.all){
   const a=all.get(k);
   if(!a||v.t>a.t||(v.t===a.t&&JSON.stringify(a)!==JSON.stringify(v))){
    const id=k.split(':')[0];if(!changes.has(id))changes.set(id,[]);
    changes.get(id).push([k.slice(6),v]);all.set(k,v)
   }else if(v.t<a.t)dirty=true
  }
  const photos=new Set();
  for(const [k,v] of all){
   if(!rem.all.has(k))dirty=true;
   if(v.deleted)continue;
   if(v.pics){notes++;pics+=v.pics.length;for(const f of v.pics)photos.add(f)}
   else marks++
  }
  for(const f of photos){
   if(images.has(f))continue;
   require(rem.files.has(f),'云端笔记缺图，已停止合并。');
   const raw=await blob(call,rem.files.get(f)),hash=await digest(asBytes(raw));
   require(f.startsWith('images/'+hash+'.'),'附图校验失败，请稍后重试。');
   images.set(f,'data:image/'+f.split('.').at(-1)+';base64,'+raw)
  }
  const sha=dirty?await push(call,rem,all,photos,images):rem.sha;
  await mergeLocal(changes,images);
  topBar=notes+' 条笔记 · '+pics+' 张附图 · '+marks+' 处高亮　'+new Date().toLocaleString('zh-CN',{hour12:false})+' · '+sha.slice(0,7);
  localStorage.setItem(prefix+'last',topBar);
  c.initialized=true
 }
 function paint(label){
  message=label;
  for(const el of document.querySelectorAll('[data-notebook-sync]'))el.textContent='笔记同步 · '+label;
  if($('msg')){$('msg').textContent=label;$('count').textContent=topBar}
  if($('start'))for(const id of ['start','end','now'])$(id).disabled=busy
 }
 async function loadBooks(){
  if(books)return;
  const r=await fetch('./notebook-books.json',{cache:'no-cache'});
  require(r.ok,'请联网更新读本索引。');books=await r.json()
 }
 async function run(connect,remember){
  clearTimeout(retry);if(busy){rerun=true;return}
  busy=true;paint('正在核对全部读本…');
  try{
   const work=async()=>{
    const c=connect||await credentials();if(!c){info=null;paint('未连接');return}
    if(!navigator.onLine)fail('已离线，联网后自动重试');
    paint('正在核对全部读本…');await loadBooks();
    for(let n=0;n<3;n++){
     try{await reconcile(c);break}catch(e){if(!e.conflict||n===2)throw e;await new Promise(r=>setTimeout(r,1000*(n+1)))}
    }
    if(connect)await seal(c,remember);
    info=c.repo;retryDelay=12000;
    localStorage.removeItem(prefix+'pending');localStorage.setItem(prefix+'time',Date.now());
    paint('已同步');if(connect)form()
   };
   if(navigator.locks)await navigator.locks.request(prefix,work);else await work()
  }catch(e){
   paint(e.name==='Error'?e.message:'连接中断，笔记保留在本机，请稍后重试。');
   if(!connect&&info&&navigator.onLine&&(!e.message||!/(私有仓库|令牌|权限|分支|格式|身份)/.test(e.message))){
    retry=setTimeout(()=>run(),retryDelay);retryDelay=Math.min(300000,retryDelay*2)
   }
  }finally{
   busy=false;paint(message);
   if(rerun){rerun=false;schedule()}
  }
 }
 function schedule(){
  localStorage.setItem(prefix+'pending','1');if(!info)return;clearTimeout(retry);
  if(busy){rerun=true;return}
  paint(navigator.onLine?'等待同步':'已离线，联网后自动重试');
  if(navigator.onLine)retry=setTimeout(()=>run(),1500)
 }
 function form(){
  if(!dialog)return;
  $('config').hidden=!!info;$('active').hidden=!info;
  $('repo').value=localStorage.getItem(repoKey)||'';$('token').value='';
  if(info){$('dest').textContent=info+' / '+branch;$('dest').href='https://github.com/'+info+'/tree/'+branch}
  paint(message)
 }
 function panel(){
  if(!dialog){
   dialog=document.createElement('dialog');dialog.id='ns-panel';
   const style=document.createElement('style');
   style.textContent='#ns-panel{box-sizing:border-box;width:min(92vw,490px);padding:26px 28px;max-height:90dvh;background:#fcfaf5;border:1px solid #b09259;color:#16272b;border-radius:6px;font:15px/1.65 system-ui,sans-serif;overflow:auto;margin:auto;text-align:left}#ns-panel::backdrop{background:#0d151bbc}#ns-panel h2{font:600 25px/1.4 serif;margin:5px 0 10px;color:#18292b}#ns-panel input:not([type=checkbox]){width:100%;box-sizing:border-box;padding:9px;background:white;border:1px solid #bba981;display:block;margin:3px 0 12px;color:#142324;font:15px/1.5 system-ui}#ns-panel p,#ns-panel small{font:14px/1.7 system-ui;color:#4b5658;margin:10px 0;white-space:normal}#ns-panel button{border:1px solid #847554;color:#17272b;padding:7px 12px;display:inline-block;cursor:pointer;background:none;font:14px/1.6 system-ui;margin:4px 2px}#ns-panel button.ns-go{background:#13292b;color:#fff}#ns-panel button:disabled{opacity:.5}#ns-panel a{color:#81550d;text-decoration:underline;overflow-wrap:anywhere}#ns-panel [hidden]{display:none!important}#ns-panel #ns-close{float:right;border:0;font-size:20px;margin:0;padding:0 4px}#ns-panel #ns-msg{display:block;color:#875510}#ns-panel #ns-count{display:block;font-size:12px}#ns-panel label{font-size:14px;display:block}';
   document.head.append(style);
   dialog.innerHTML='<button id="ns-close" aria-label="关闭同步设置">×</button><small>PRIVATE NOTEBOOK　／　GITHUB</small><h2>笔记同步</h2>'+
   '<b id="ns-msg" role="status"></b><small id="ns-count"></small><p>合并本浏览器所有读本已保存的文字、附图与高亮，含存入笔记的截图。草稿、整本原页和练习记录留在本机。</p>'+
   '<div id="ns-config"><label>本人名下的私有仓库<input id="ns-repo" autocomplete="off" spellcheck="false" placeholder="用户名/仓库名"></label>'+
   '<label>GitHub 精细授权令牌<input id="ns-token" type="password" autocomplete="off" placeholder="仅发送给 GitHub API"></label>'+
   '<p><a href="https://github.com/settings/personal-access-tokens/new?name=Study+Notes&amp;contents=write" rel="noopener noreferrer" target="_blank">创建令牌 ↗</a>　仅选一个私有仓库，授予 Contents 读写权限。建议使用独立的笔记仓库。请勿将令牌发给任何人。</p>'+
   '<label><input id="ns-remember" type="checkbox"> 在这台私人设备保持连接</label><p>默认仅此标签页，勾选后重开浏览器也会自动同步。仅在信任此站点及其同域页面时连接。笔记以可读形式保存在独立分支，仓库成员可查看历史版本。</p>'+
   '<button id="ns-start" class="ns-go">连接并同步全部笔记</button></div>'+
   '<div id="ns-active"><a id="ns-dest" rel="noopener noreferrer" target="_blank"></a><p>保存或导入后自动同步。换设备请连接同一仓库。相同记录以修改时间较新者为准，删除也会同步，历史版本仍保留在 GitHub。</p>'+
   '<button id="ns-now" class="ns-go">立即同步全部</button><button id="ns-end">断开此浏览器</button></div>';
   document.body.append(dialog);
   $('close').onclick=()=>dialog.close();dialog.onclose=()=>{$('token').value=''};
   $('now').onclick=()=>run();$('end').onclick=()=>forget().catch(()=>paint('断开失败，请重试。'));
   $('start').onclick=()=>{
    const repo=$('repo').value.trim(),token=$('token').value.trim();
    if(!ownerName.test(repo)||repo.endsWith('/.')||repo.endsWith('/..')||!token.startsWith('github_'+'pat_'))return paint('请填写用户名/仓库名以及精细授权令牌。');
    $('token').value='';run({repo,token},$('remember').checked)
   }
  }
  form();if(!dialog.open)dialog.showModal()
 }
 document.addEventListener('click',e=>{if(e.target.closest('[data-notebook-sync]'))panel()});
 window.addEventListener('notebook-save',schedule);
 window.addEventListener('notebook-panel',()=>paint(message));
 window.addEventListener('online',()=>{if(info)run()});
 window.addEventListener('storage',e=>{if([ticket,repoKey].includes(e.key))init();else if(e.key===prefix+'last'&&info){topBar=e.newValue;paint('已同步')}});
 document.addEventListener('visibilitychange',()=>{
  if(!info)return;
  if(document.hidden){if(localStorage.getItem(prefix+'pending')&&!busy)run()}
  else if(Date.now()-Number(localStorage.getItem(prefix+'time')||0)>60000||localStorage.getItem(prefix+'pending'))run()
 });
 async function init(){
  info=null;
  try{const c=await credentials();if(c){
    info=c.repo;topBar=localStorage.getItem(prefix+'last')||'';paint('检查更新');form();
    if(localStorage.getItem(prefix+'pending')||Date.now()-Number(localStorage.getItem(prefix+'time'))>60000)await run();
    else paint('已同步')
   }else{paint('未连接');form()}
  }catch{paint('请重新连接私有仓库')}
 }
 init()
})();
