'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const cp=require('node:child_process');
const rateLimit=require('express-rate-limit');
const bcrypt=require('bcryptjs');

module.exports=function mountDevelopmentPlatform(app,db,auth){
 const limiter=rateLimit({windowMs:60000,limit:100,standardHeaders:true,legacyHeaders:false});
 const aiLimiter=rateLimit({windowMs:3600000,limit:10,standardHeaders:true,legacyHeaders:false});
 const builds=new Map();
 const adminSessions=new Map(),adminCookie='tx_admin_session';
 const adminLoginLimiter=rateLimit({windowMs:15*60*1000,limit:5,standardHeaders:true,legacyHeaders:false});
 const adminUsers=()=>new Set(['txmmy01',...String(process.env.ADMIN_USERS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)]);
 function adminOnly(req,res,next){if(!adminUsers().has(String(req.user.username).toLowerCase()))return res.sendStatus(403);const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(adminCookie+'='))?.slice(adminCookie.length+1);let token='';try{token=decodeURIComponent(raw||'')}catch{}const session=adminSessions.get(token);if(!session||session.userId!==req.user.id||session.expiresAt<Date.now()){if(token)adminSessions.delete(token);res.clearCookie(adminCookie,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/api/admin'});return res.status(423).json({error:'Admin-Zugang gesperrt. Bitte erneut mit deinem Kontopasswort freischalten.'})}next();}
 db.exec("CREATE TABLE IF NOT EXISTS site_maintenance(key TEXT PRIMARY KEY,enabled INTEGER NOT NULL DEFAULT 0,message TEXT NOT NULL DEFAULT '',updated_at INTEGER NOT NULL DEFAULT 0)");
 db.exec("CREATE TABLE IF NOT EXISTS dev_repos(id INTEGER PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL,description TEXT NOT NULL DEFAULT '',visibility TEXT NOT NULL DEFAULT 'private',created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,UNIQUE(owner_id,name));CREATE TABLE IF NOT EXISTS dev_files(repo_id INTEGER NOT NULL REFERENCES dev_repos(id) ON DELETE CASCADE,path TEXT NOT NULL,content TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(repo_id,path));CREATE TABLE IF NOT EXISTS dev_commits(id INTEGER PRIMARY KEY,repo_id INTEGER NOT NULL REFERENCES dev_repos(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id),message TEXT NOT NULL,snapshot TEXT NOT NULL,created_at INTEGER NOT NULL)");
 try{db.exec("ALTER TABLE dev_repos ADD COLUMN icon TEXT NOT NULL DEFAULT 'code'")}catch{}
 const validName=s=>/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,39}$/.test(s)&&!s.includes('..');
 function safePath(v){const p=String(v||'').replace(/\\/g,'/');if(!p||p.length>180||p.startsWith('/')||p.split('/').some(x=>!x||x==='.'||x==='..'||!/^[a-zA-Z0-9._@+-]+$/.test(x)))return null;return p;}
 function access(req,id,write=false){const repo=db.prepare('SELECT r.*,u.username owner_name FROM dev_repos r JOIN users u ON u.id=r.owner_id WHERE r.id=?').get(id);if(!repo)return{status:404};if(write&&repo.owner_id!==req.user.id)return{status:403};if(!write&&repo.visibility!=='public'&&repo.owner_id!==req.user.id)return{status:404};return{repo};}
 function files(id){return db.prepare('SELECT path,content FROM dev_files WHERE repo_id=? ORDER BY path').all(id);}
 function emit(job,type,data){const item={type,data,at:Date.now()};job.events.push(item);if(job.events.length>1200)job.events.shift();for(const res of job.listeners){try{res.write('data: '+JSON.stringify(item)+'\n\n')}catch{}}}
 function finish(job,ok,code){job.done=true;job.ok=ok;job.exitCode=code;emit(job,'done',{ok,exitCode:code,artifacts:job.artifacts||[]});for(const res of job.listeners)try{res.end()}catch{}job.listeners.clear();if(job.cleanupTimer)clearTimeout(job.cleanupTimer);job.cleanupTimer=setTimeout(()=>{for(const res of job.listeners)try{res.end()}catch{};fs.rmSync(job.dir,{recursive:true,force:true});builds.delete(job.id)},10*60*1000);if(job.cleanupTimer.unref)job.cleanupTimer.unref();}
 app.get('/api/repos',auth,limiter,(req,res)=>{const repositories=db.prepare("SELECT r.id,r.name,r.description,r.visibility,r.icon,r.created_at,r.updated_at,u.username owner,(SELECT COUNT(*) FROM dev_files f WHERE f.repo_id=r.id) file_count,(SELECT COUNT(*) FROM dev_commits c WHERE c.repo_id=r.id) commit_count FROM dev_repos r JOIN users u ON u.id=r.owner_id WHERE r.owner_id=? OR r.visibility='public' ORDER BY r.updated_at DESC LIMIT 200").all(req.user.id);res.set('Cache-Control','no-store').json({repositories});});
 app.post('/api/repos',auth,limiter,(req,res)=>{const name=String(req.body.name||'').trim(),description=String(req.body.description||'').trim().slice(0,240),visibility=req.body.visibility==='public'?'public':'private',icon=/^(code|globe|gamepad|terminal|bot|rocket|palette|database|book|shield|music|image)$/.test(String(req.body.icon||''))?String(req.body.icon):'code';if(!validName(name))return res.status(400).json({error:'Name: 2–40 Zeichen, Buchstaben, Zahlen, Punkt, _ oder -.'});try{const now=Date.now(),r=db.prepare('INSERT INTO dev_repos(owner_id,name,description,visibility,created_at,updated_at,icon) VALUES(?,?,?,?,?,?,?)').run(req.user.id,name,description,visibility,now,now,icon),id=Number(r.lastInsertRowid),readme='# '+name+'\n\n'+(description||'Mein neues TxmmyLabs-Projekt.')+'\n';db.prepare('INSERT INTO dev_files(repo_id,path,content,updated_at) VALUES(?,?,?,?)').run(id,'README.md',readme,now);db.prepare('INSERT INTO dev_commits(repo_id,user_id,message,snapshot,created_at) VALUES(?,?,?,?,?)').run(id,req.user.id,'Initial commit',JSON.stringify([{path:'README.md',content:readme}]),now);res.status(201).json({repository:{id,name,description,visibility,icon,owner:req.user.username}});}catch(e){if(String(e.code).includes('UNIQUE'))return res.status(409).json({error:'Repository mit diesem Namen existiert bereits.'});console.error(e);res.status(500).json({error:'Repository konnte nicht erstellt werden.'});}});
 app.get('/api/repos/:id',auth,limiter,(req,res)=>{const a=access(req,Number(req.params.id));if(a.status)return res.sendStatus(a.status);const r=a.repo,listing=db.prepare('SELECT path,LENGTH(content) size,updated_at FROM dev_files WHERE repo_id=? ORDER BY path').all(r.id),commits=db.prepare('SELECT c.id,c.message,c.created_at,u.username FROM dev_commits c JOIN users u ON u.id=c.user_id WHERE c.repo_id=? ORDER BY c.id DESC LIMIT 30').all(r.id);res.set('Cache-Control','no-store').json({repository:{id:r.id,name:r.name,description:r.description,visibility:r.visibility,owner:r.owner_name,updated_at:r.updated_at,isOwner:r.owner_id===req.user.id},files:listing,commits});});
 app.get('/api/repos/:id/file',auth,limiter,(req,res)=>{const a=access(req,Number(req.params.id));if(a.status)return res.sendStatus(a.status);const p=safePath(req.query.path);if(!p)return res.status(400).json({error:'Ungültiger Dateipfad.'});const file=db.prepare('SELECT path,content,updated_at FROM dev_files WHERE repo_id=? AND path=?').get(a.repo.id,p);if(!file)return res.sendStatus(404);res.set('Cache-Control','no-store').json({file,editable:a.repo.owner_id===req.user.id});});
 app.put('/api/repos/:id/file',auth,limiter,(req,res)=>{const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);const p=safePath(req.body.path),content=req.body.content;if(!p||typeof content!=='string'||Buffer.byteLength(content)>200000)return res.status(400).json({error:'Ungültiger Pfad oder Datei größer als 200 KB.'});const count=db.prepare('SELECT COUNT(*) n FROM dev_files WHERE repo_id=?').get(a.repo.id).n;if(!db.prepare('SELECT 1 FROM dev_files WHERE repo_id=? AND path=?').get(a.repo.id,p)&&count>=300)return res.status(400).json({error:'Maximal 300 Dateien pro Repository.'});const now=Date.now();db.prepare('INSERT INTO dev_files(repo_id,path,content,updated_at) VALUES(?,?,?,?) ON CONFLICT(repo_id,path) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at').run(a.repo.id,p,content,now);db.prepare('UPDATE dev_repos SET updated_at=? WHERE id=?').run(now,a.repo.id);res.json({ok:true,path:p,updated_at:now});});
 app.post('/api/repos/:id/folder',auth,limiter,(req,res)=>{const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);const p=safePath(String(req.body.path||'').replace(/\/+$/,''));if(!p||p.includes('.keep'))return res.status(400).json({error:'Ungültiger Ordnerpfad.'});const marker=p+'/.keep';const now=Date.now();try{db.prepare('INSERT INTO dev_files(repo_id,path,content,updated_at) VALUES(?,?,?,?)').run(a.repo.id,marker,'',now);db.prepare('UPDATE dev_repos SET updated_at=? WHERE id=?').run(now,a.repo.id);res.status(201).json({ok:true,path:p})}catch(e){res.status(409).json({error:'Ordner existiert bereits oder kann nicht angelegt werden.'})}});
 app.delete('/api/repos/:id/file',auth,limiter,(req,res)=>{const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);const p=safePath(req.body.path);if(!p)return res.status(400).json({error:'Ungültiger Pfad.'});if(p==='README.md')return res.status(400).json({error:'README.md kann nicht gelöscht werden.'});db.prepare('DELETE FROM dev_files WHERE repo_id=? AND path=?').run(a.repo.id,p);db.prepare('UPDATE dev_repos SET updated_at=? WHERE id=?').run(Date.now(),a.repo.id);res.json({ok:true});});
 app.post('/api/repos/:id/commit',auth,limiter,(req,res)=>{const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);const message=String(req.body.message||'').trim().slice(0,120);if(message.length<3)return res.status(400).json({error:'Commit-Nachricht mindestens 3 Zeichen.'});const snapshot=JSON.stringify(files(a.repo.id));if(Buffer.byteLength(snapshot)>1500000)return res.status(400).json({error:'Snapshot ist größer als 1,5 MB.'});const now=Date.now(),r=db.prepare('INSERT INTO dev_commits(repo_id,user_id,message,snapshot,created_at) VALUES(?,?,?,?,?)').run(a.repo.id,req.user.id,message,snapshot,now);db.prepare('UPDATE dev_repos SET updated_at=? WHERE id=?').run(now,a.repo.id);res.status(201).json({commit:{id:Number(r.lastInsertRowid),message,created_at:now}});});
 app.get('/api/repos/:id/commits/:commitId',auth,limiter,(req,res)=>{const a=access(req,Number(req.params.id));if(a.status)return res.sendStatus(a.status);const c=db.prepare('SELECT id,message,snapshot,created_at FROM dev_commits WHERE repo_id=? AND id=?').get(a.repo.id,Number(req.params.commitId));if(!c)return res.sendStatus(404);res.json({commit:{id:c.id,message:c.message,created_at:c.created_at,files:JSON.parse(c.snapshot)}});});
 app.post('/api/repos/:id/commits/:commitId/restore',auth,limiter,(req,res)=>{
  const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);
  const target=db.prepare('SELECT id,message,snapshot FROM dev_commits WHERE repo_id=? AND id=?').get(a.repo.id,Number(req.params.commitId));
  if(!target)return res.sendStatus(404);
  let snapshot;try{snapshot=JSON.parse(target.snapshot)}catch{return res.status(400).json({error:'Commit-Snapshot ist beschädigt.'})}
  if(!Array.isArray(snapshot)||snapshot.length>300)return res.status(400).json({error:'Ungültiger Commit-Snapshot.'});
  const prepared=[];let total=0;const seen=new Set();
  for(const item of snapshot){const p=safePath(item.path);if(!p||seen.has(p)||typeof item.content!=='string')return res.status(400).json({error:'Ungültiger Dateipfad im Snapshot.'});seen.add(p);total+=Buffer.byteLength(item.content);prepared.push({path:p,content:item.content})}
  if(total>1500000)return res.status(400).json({error:'Snapshot ist zu groß.'});
  const now=Date.now();
  try{db.transaction(()=>{db.prepare('DELETE FROM dev_files WHERE repo_id=?').run(a.repo.id);const save=db.prepare('INSERT INTO dev_files(repo_id,path,content,updated_at) VALUES(?,?,?,?)');for(const item of prepared)save.run(a.repo.id,item.path,item.content,now);db.prepare('UPDATE dev_repos SET updated_at=? WHERE id=?').run(now,a.repo.id);db.prepare('INSERT INTO dev_commits(repo_id,user_id,message,snapshot,created_at) VALUES(?,?,?,?,?)').run(a.repo.id,req.user.id,'Restore commit #'+target.id+' · '+target.message,JSON.stringify(prepared),now)})();res.json({ok:true,restored:prepared.length})}catch(e){console.error(e);res.status(500).json({error:'Commit konnte nicht wiederhergestellt werden.'})}
 });
 app.get('/api/repos/:id/preview',auth,limiter,(req,res)=>{
  const a=access(req,Number(req.params.id));if(a.status)return res.sendStatus(a.status);
  const all=files(a.repo.id),find=p=>all.find(f=>f.path===p);
  const entry=find('index.html')||find('public/index.html');if(!entry)return res.status(404).send('Keine index.html im Projekt gefunden.');
  const css=find('style.css')||find('styles.css')||find('public/style.css');
  const js=find('script.js')||find('app.js')||find('public/script.js');
  let html=entry.content;
  const style=css?'<style>'+css.content.split('</style').join('<\\/style')+'</style>':'';
  const script=js?'<script>'+js.content.split('</script').join('<\\/script')+'</script>':'';
  if(style){if(html.includes('</head>'))html=html.replace('</head>',style+'</head>');else html=style+html}
  if(script){if(html.includes('</body>'))html=html.replace('</body>',script+'</body>');else html+=script}
  res.set({'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-ancestors 'self'"});
  res.send(html);
 });
 app.get('/api/repos/:id/builds/:buildId/events',auth,limiter,(req,res)=>{const a=access(req,Number(req.params.id));if(a.status)return res.sendStatus(a.status);const job=builds.get(req.params.buildId);if(!job||job.repoId!==a.repo.id||job.ownerId!==req.user.id)return res.sendStatus(404);res.set({'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});res.flushHeaders();res.write('retry: 1500\n\n');const listener=res;job.listeners.add(listener);for(const item of job.events)res.write('data: '+JSON.stringify(item)+'\n\n');if(job.done)res.end();req.on('close',()=>job.listeners.delete(listener));});
 app.post('/api/repos/:id/builds/:buildId/cancel',auth,limiter,(req,res)=>{const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);const job=builds.get(req.params.buildId);if(!job||job.repoId!==a.repo.id||job.ownerId!==req.user.id)return res.sendStatus(404);if(job.done)return res.json({ok:true,done:true});emit(job,'log',{stream:'system',text:'\nBuild vom Nutzer abgebrochen.\n'});job.child?.kill('SIGTERM');setTimeout(()=>{if(!job.done)job.child?.kill('SIGKILL')},2500).unref();res.json({ok:true});});


 // General project terminal: commands execute in a disposable, isolated container.
 const terminalLimiter=rateLimit({windowMs:3600000,limit:12,standardHeaders:true,legacyHeaders:false});
 app.post('/api/repos/:id/run',auth,terminalLimiter,(req,res)=>{
  const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);
  const command=String(req.body.command||'').trim();
  if(!command||command.length>600||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(command))return res.status(400).json({error:'Gib einen Befehl mit maximal 600 Zeichen ein.'});
  if(/\b(docker|podman|sudo|su|mount|umount|nsenter|unshare|chroot|systemctl|service|iptables|reboot|shutdown|ssh|scp|sftp|nc|ncat|socat)\b/i.test(command))return res.status(400).json({error:'Dieser System-/Netzwerkbefehl ist in der Projektkonsole gesperrt.'});
  if([...builds.values()].some(b=>b.ownerId===req.user.id&&!b.done))return res.status(429).json({error:'Du hast bereits einen Build oder Befehl laufen.'});
  const dockerHost=String(process.env.DOCKER_HOST||'');if(!/^unix:\/\/\/run\/user\/\d+\/docker\.sock$/.test(dockerHost))return res.status(503).json({error:'Terminal aus Sicherheitsgründen gesperrt: Rootless-Docker-Socket in DOCKER_HOST konfigurieren (unix:///run/user/<UID>/docker.sock). Kein rootful Docker verwenden.'});
  const image='node:22-bookworm-slim',check=cp.spawnSync('docker',['image','inspect',image],{encoding:'utf8',timeout:10000});
  if(check.error||check.status!==0)return res.status(503).json({error:'Terminal-Worker fehlt. Das Docker-Image node:22-bookworm-slim muss auf dem Server bereitliegen.'});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'txmmy-run-'));
  try{for(const f of files(a.repo.id)){if(f.path.endsWith('/.keep'))continue;const target=path.resolve(dir,f.path);if(!target.startsWith(dir+path.sep))throw new Error('Ungültiger Pfad');fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o777});fs.chmodSync(path.dirname(target),0o777);fs.writeFileSync(target,f.content,{mode:0o666});fs.chmodSync(target,0o666)}fs.chmodSync(dir,0o777)}catch(e){fs.rmSync(dir,{recursive:true,force:true});return res.status(400).json({error:'Projektdateien ungültig: '+String(e.message).slice(0,120)})}
  const id=crypto.randomUUID(),job={id,repoId:a.repo.id,ownerId:req.user.id,dir,events:[],listeners:new Set(),done:false,artifacts:[],logBytes:0};builds.set(id,job);
  emit(job,'status',{text:'Isolierter Container startet · Arbeitsordner: /workspace/'+a.repo.name});
  const args=['run','--rm','--network=none','--memory=512m','--memory-swap=512m','--cpus=1','--pids-limit=64','--ulimit','nofile=256:256','--read-only','--security-opt=no-new-privileges','--cap-drop=ALL','--user','10001:10001','--tmpfs','/tmp:rw,noexec,nosuid,size=96m,uid=10001,gid=10001','-e','HOME=/tmp','-e','npm_config_cache=/tmp/npm-cache','-v',dir+':/workspace/'+a.repo.name+':rw','-w','/workspace/'+a.repo.name,'--entrypoint','/bin/sh',image,'-lc','cd /workspace/'+a.repo.name+' && '+command];
  try{const child=cp.spawn('docker',args,{stdio:['ignore','pipe','pipe']});job.child=child;const append=(stream,chunk)=>{const value=chunk.toString();job.logBytes+=Buffer.byteLength(value);if(job.logBytes<=120000)emit(job,'log',{stream,text:value})};child.stdout.on('data',c=>append('stdout',c));child.stderr.on('data',c=>append('stderr',c));job.timeout=setTimeout(()=>{emit(job,'log',{stream:'system',text:'\nZeitlimit von 120 Sekunden erreicht.\n'});child.kill('SIGTERM');setTimeout(()=>{if(!job.done)child.kill('SIGKILL')},2500).unref()},120000);child.on('error',e=>{clearTimeout(job.timeout);emit(job,'log',{stream:'system',text:'Worker-Fehler: '+e.message+'\n'});finish(job,false,-1)});child.on('close',code=>{if(job.done)return;clearTimeout(job.timeout);finish(job,code===0,code)});res.status(202).json({buildId:id,eventsUrl:'/api/repos/'+a.repo.id+'/builds/'+id+'/events',cancelUrl:'/api/repos/'+a.repo.id+'/builds/'+id+'/cancel'})}catch(e){clearTimeout(job.timeout);finish(job,false,-1);res.status(503).json({error:'Befehl konnte nicht gestartet werden: '+String(e.message||e).slice(0,160)})}
 });


 app.post('/api/repos/:id/ai-workspace/apply',auth,aiLimiter,(req,res)=>{
  const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);
  const changes=req.body.changes;if(!Array.isArray(changes)||!changes.length||changes.length>12)return res.status(400).json({error:'Ungültiges Änderungspaket (1–12 Dateien).'});
  const seen=new Set(),prepared=[];let total=0;
  for(const item of changes){const p=safePath(item.path);if(!p||seen.has(p)||typeof item.content!=='string'||Buffer.byteLength(item.content)>200000)return res.status(400).json({error:'Ungültiger Dateipfad oder Inhalt.'});seen.add(p);total+=Buffer.byteLength(item.content);prepared.push({path:p,content:item.content})}
  if(total>500000)return res.status(400).json({error:'Änderungspaket ist größer als 500 KB.'});
  const existing=db.prepare('SELECT COUNT(*) n FROM dev_files WHERE repo_id=?').get(a.repo.id).n,newCount=prepared.filter(x=>!db.prepare('SELECT 1 FROM dev_files WHERE repo_id=? AND path=?').get(a.repo.id,x.path)).length;
  if(existing+newCount>300)return res.status(400).json({error:'Maximal 300 Dateien pro Repository.'});
  const now=Date.now();
  try{db.transaction(()=>{const save=db.prepare('INSERT INTO dev_files(repo_id,path,content,updated_at) VALUES(?,?,?,?) ON CONFLICT(repo_id,path) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at');for(const item of prepared)save.run(a.repo.id,item.path,item.content,now);db.prepare('UPDATE dev_repos SET updated_at=? WHERE id=?').run(now,a.repo.id)})();res.set('Cache-Control','no-store').json({ok:true,saved:prepared.length,paths:prepared.map(x=>x.path)})}catch(e){console.error(e);res.status(500).json({error:'KI-Änderungen konnten nicht atomar gespeichert werden.'})}
 });

 // AI coding assistant: Ollama local model, repository context, never auto-executes output.
 app.post('/api/repos/:id/ai',auth,aiLimiter,async(req,res)=>{
  const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);
  const task=String(req.body.task||'').trim().slice(0,1600),target=safePath(req.body.path||'');
  if(task.length<8)return res.status(400).json({error:'Bitte beschreibe die Aufgabe genauer.'});
  const all=files(a.repo.id),selected=target?all.find(f=>f.path===target):null;
  if(target&&!selected)return res.sendStatus(404);
  const context=all.slice(0,15).map(f=>'FILE '+f.path+'\n'+f.content.slice(0,7000)).join('\n\n').slice(0,30000);
  const base=String(process.env.OLLAMA_URL||'http://127.0.0.1:11434').replace(/\/$/,'');
  const model=String(req.body.model||process.env.AI_CODE_MODEL||'qwen2.5-coder:7b').slice(0,100);
  try{
   const tags=await fetch(base+'/api/tags',{signal:AbortSignal.timeout(8000)});if(!tags.ok)throw new Error('Ollama nicht erreichbar');
   const models=await tags.json();if(!(models.models||[]).some(m=>m.name===model))return res.status(400).json({error:'Modell nicht installiert: '+model,models:(models.models||[]).map(m=>m.name)});
   const prompt='Aufgabe: '+task+'\nZieldatei: '+(target||'Analyse')+'\nAktueller Inhalt:\n'+(selected?selected.content:'')+'\nProjektdateien:\n'+context;
   const out=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,stream:false,messages:[{role:'system',content:'Du bist TxmmyLabs Code Assistant. Liefere bei einer Zieldatei ausschließlich den vollständigen Dateiinhalt ohne Markdown-Codezaun. Schreibe sicheren, wartbaren Code.'},{role:'user',content:prompt}],options:{temperature:0.2,num_ctx:8192}}),signal:AbortSignal.timeout(120000)});
   if(!out.ok)throw new Error('Ollama HTTP '+out.status);let content=String((await out.json()).message?.content||'').trim().replace(/^\x60{3}[a-zA-Z0-9_-]*\s*/,'').replace(/\s*\x60{3}$/,'').trim();
   if(!content)throw new Error('Keine KI-Ausgabe');if(Buffer.byteLength(content)>200000)return res.status(400).json({error:'KI-Ausgabe zu groß'});
   res.set('Cache-Control','no-store').json({model,path:target,content,saved:false});
  }catch(e){res.status(503).json({error:'KI-Assistent: '+String(e.message||e).slice(0,160)})}
 });

 // Multi-file AI edits are proposals until the user explicitly applies them.
 app.post('/api/repos/:id/ai-workspace',auth,aiLimiter,async(req,res)=>{
  const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);
  const task=String(req.body.task||'').trim().slice(0,1600);if(task.length<8)return res.status(400).json({error:'Bitte beschreibe die Änderung genauer.'});
  const all=files(a.repo.id),context=all.slice(0,25).map(f=>'FILE '+f.path+'\n'+f.content.slice(0,6500)).join('\n\n').slice(0,42000),base=String(process.env.OLLAMA_URL||'http://127.0.0.1:11434').replace(/\/$/,'');
  const model=String(req.body.model||process.env.AI_CODE_MODEL||'qwen2.5-coder:7b').slice(0,100);
  try{const tags=await fetch(base+'/api/tags',{signal:AbortSignal.timeout(8000)});if(!tags.ok)throw new Error('Ollama nicht erreichbar');const models=await tags.json();if(!(models.models||[]).some(m=>m.name===model))return res.status(400).json({error:'Modell nicht installiert: '+model,models:(models.models||[]).map(m=>m.name)});
   const prompt='Aufgabe: '+task+'\nRepository: '+a.repo.name+'\nProjektdateien:\n'+context+'\n\nErstelle alle nötigen Dateiänderungen. Antworte AUSSCHLIESSLICH als gültiges JSON: {"changes":[{"path":"relativer/pfad.ext","content":"vollständiger Dateiinhalt"}]}. Keine Markdown-Codeblöcke oder Erklärungen. Maximal 12 Dateien. Gib vollständigen Inhalt jeder geänderten Datei. Keine absoluten Pfade und keine .. Segmente.';
   const out=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model,stream:false,messages:[{role:'system',content:'Du bist ein sorgfältiger Senior-Softwareentwickler. Bearbeite mehrere Dateien konsistent und gib ausschließlich valides JSON zurück.'},{role:'user',content:prompt}],format:'json',options:{temperature:0.15,num_ctx:12288}}),signal:AbortSignal.timeout(180000)});
   if(!out.ok)throw new Error('Ollama HTTP '+out.status);let raw=String((await out.json()).message?.content||'').trim().replace(/^\x60{3}[a-zA-Z0-9_-]*\s*/,'').replace(/\s*\x60{3}$/,'').trim();const parsed=JSON.parse(raw),changes=parsed.changes;
   if(!Array.isArray(changes)||!changes.length||changes.length>12)throw new Error('Keine gültige Dateiliste (maximal 12 Dateien).');
   const seen=new Set(),validated=[];for(const item of changes){const p=safePath(item.path);if(!p||seen.has(p)||typeof item.content!=='string'||Buffer.byteLength(item.content)>200000)throw new Error('KI-Dateipfad oder Inhalt ungültig.');seen.add(p);validated.push({path:p,content:item.content,existing:all.some(f=>f.path===p)})}
   if(validated.reduce((n,x)=>n+Buffer.byteLength(x.content),0)>500000)throw new Error('KI-Änderungspaket ist zu groß.');
   res.set('Cache-Control','no-store').json({model,changes:validated,saved:false});
  }catch(e){res.status(503).json({error:'KI-Projektbearbeitung: '+String(e.message||e).slice(0,180)})}
 });

 app.post('/api/admin/unlock',auth,adminLoginLimiter,(req,res)=>{
  if(!adminUsers().has(String(req.user.username).toLowerCase()))return res.sendStatus(403);
  const password=String(req.body.password||'');if(!password||password.length>72)return res.status(400).json({error:'Bitte gib dein Kontopasswort ein.'});
  const account=db.prepare('SELECT password_hash FROM users WHERE id=?').get(req.user.id);
  if(!account||!bcrypt.compareSync(password,account.password_hash))return res.status(401).json({error:'Passwort falsch.'});
  const token=crypto.randomBytes(32).toString('hex');adminSessions.set(token,{userId:req.user.id,expiresAt:Date.now()+15*60*1000});
  res.cookie(adminCookie,token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/api/admin',maxAge:15*60*1000});
  res.set('Cache-Control','no-store').json({ok:true,expiresIn:900});
 });
 app.post('/api/admin/lock',auth,(req,res)=>{const raw=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(adminCookie+'='))?.slice(adminCookie.length+1);let token='';try{token=decodeURIComponent(raw||'')}catch{}if(token)adminSessions.delete(token);res.clearCookie(adminCookie,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/api/admin'});res.json({ok:true})});
 app.get('/api/admin/overview',auth,adminOnly,limiter,(req,res)=>{
  const stats={users:db.prepare('SELECT COUNT(*) n FROM users').get().n,repositories:db.prepare('SELECT COUNT(*) n FROM dev_repos').get().n,files:db.prepare('SELECT COUNT(*) n FROM dev_files').get().n,commits:db.prepare('SELECT COUNT(*) n FROM dev_commits').get().n,sessions:db.prepare('SELECT COUNT(*) n FROM sessions WHERE expires_at>?').get(Date.now()).n,runningBuilds:[...builds.values()].filter(b=>!b.done).length};
  const users=db.prepare('SELECT id,username,created_at FROM users ORDER BY id DESC LIMIT 25').all();
  const repositories=db.prepare('SELECT r.id,r.name,r.visibility,u.username owner,(SELECT COUNT(*) FROM dev_files f WHERE f.repo_id=r.id) files FROM dev_repos r JOIN users u ON u.id=r.owner_id ORDER BY r.updated_at DESC LIMIT 30').all();
  res.set('Cache-Control','no-store').json({stats,users,repositories});
 });
 app.delete('/api/admin/repos/:id',auth,adminOnly,limiter,(req,res)=>{
  const id=Number(req.params.id);for(const b of builds.values())if(b.repoId===id&&!b.done){b.child?.kill('SIGTERM');finish(b,false,-1)}
  const r=db.prepare('DELETE FROM dev_repos WHERE id=?').run(id);if(!r.changes)return res.sendStatus(404);res.json({ok:true});
 });
 app.get('/api/site/status',(req,res)=>{const rows=db.prepare('SELECT key,enabled,message FROM site_maintenance').all();const maintenance={};for(const row of rows)maintenance[row.key]={enabled:!!row.enabled,message:row.message};res.set('Cache-Control','no-store').json({maintenance})});
 app.get('/api/admin/maintenance',auth,adminOnly,limiter,(req,res)=>{const rows=db.prepare('SELECT key,enabled,message,updated_at FROM site_maintenance ORDER BY key').all();res.set('Cache-Control','no-store').json({items:rows})});
 app.put('/api/admin/maintenance',auth,adminOnly,limiter,(req,res)=>{const key=String(req.body.key||'').trim();const enabled=req.body.enabled===true;const message=String(req.body.message||'').trim().slice(0,180);if(!/^(games|code|code-terminal|code-ai|code-explorer|voice|multiplayer|ultimate|game:[a-z0-9-]{2,40})$/.test(key))return res.status(400).json({error:'Ungültiger Bereich.'});db.prepare('INSERT INTO site_maintenance(key,enabled,message,updated_at) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET enabled=excluded.enabled,message=excluded.message,updated_at=excluded.updated_at').run(key,enabled?1:0,message,Date.now());res.json({ok:true,key,enabled,message})});
 app.patch('/api/repos/:id/settings',auth,limiter,(req,res)=>{
  const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);
  const description=String(req.body.description||'').slice(0,240),icon=String(req.body.icon||'code');
  if(!/^(code|globe|gamepad|terminal|bot|rocket|palette|database|book|shield|music|image)$/.test(icon))return res.status(400).json({error:'Ungültiges Icon'});
  db.prepare('UPDATE dev_repos SET description=?,icon=?,updated_at=? WHERE id=?').run(description,icon,Date.now(),a.repo.id);
  res.json({ok:true,description,icon});
 });
 app.delete('/api/repos/:id',auth,limiter,(req,res)=>{
  const a=access(req,Number(req.params.id),true);if(a.status)return res.sendStatus(a.status);
  for(const b of builds.values())if(b.repoId===a.repo.id&&!b.done){b.child?.kill('SIGTERM');finish(b,false,-1)}
  db.prepare('DELETE FROM dev_repos WHERE id=?').run(a.repo.id);res.json({ok:true});
 });

};