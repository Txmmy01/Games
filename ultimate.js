'use strict';
const rateLimit=require('express-rate-limit');
module.exports=function mountUltimate(app,db,auth,ollama){
 const limit=rateLimit({windowMs:60000,limit:60,standardHeaders:true,legacyHeaders:false});
 const aiLimit=rateLimit({windowMs:3600000,limit:5,standardHeaders:true,legacyHeaders:false});
 db.exec(\`
 CREATE TABLE IF NOT EXISTS profiles(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,bio TEXT NOT NULL DEFAULT '',level INTEGER NOT NULL DEFAULT 1,xp INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS friendships(id INTEGER PRIMARY KEY,requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,status TEXT NOT NULL CHECK(status IN ('pending','accepted')),created_at INTEGER NOT NULL,UNIQUE(requester_id,addressee_id),CHECK(requester_id<>addressee_id));
 CREATE TABLE IF NOT EXISTS scores(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,game TEXT NOT NULL,score INTEGER NOT NULL,created_at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS scores_board ON scores(game,score DESC,created_at);
 CREATE TABLE IF NOT EXISTS tournaments(id INTEGER PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,game TEXT NOT NULL,starts_at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'open',created_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS tournament_players(tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,joined_at INTEGER NOT NULL,PRIMARY KEY(tournament_id,user_id));
 CREATE TABLE IF NOT EXISTS user_games(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,html TEXT NOT NULL,css TEXT NOT NULL,js TEXT NOT NULL,updated_at INTEGER NOT NULL);
 \`);
 const me=(req)=>req.user.id;
 app.get('/api/ultimate/profile',auth,limit,(req,res)=>{
  db.prepare('INSERT OR IGNORE INTO profiles(user_id,updated_at) VALUES(?,?)').run(me(req),Date.now());
  const p=db.prepare('SELECT bio,level,xp,updated_at FROM profiles WHERE user_id=?').get(me(req));
  const stats=db.prepare('SELECT COUNT(*) games,COALESCE(MAX(score),0) best FROM scores WHERE user_id=?').get(me(req));
  const friends=db.prepare("SELECT COUNT(*) n FROM friendships WHERE status='accepted' AND (requester_id=? OR addressee_id=?)").get(me(req),me(req)).n;
  res.set('Cache-Control','no-store').json({profile:{username:req.user.username,...p,...stats,friends}});
 });
 app.put('/api/ultimate/profile',auth,limit,(req,res)=>{
  const bio=String(req.body.bio||'').trim().slice(0,240);
  db.prepare('INSERT INTO profiles(user_id,bio,updated_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET bio=excluded.bio,updated_at=excluded.updated_at').run(me(req),bio,Date.now());
  res.json({ok:true});
 });
 app.get('/api/ultimate/users/:username',auth,limit,(req,res)=>{
  const u=db.prepare('SELECT id,username,created_at FROM users WHERE username=? COLLATE NOCASE').get(String(req.params.username).slice(0,20));
  if(!u)return res.sendStatus(404);
  const p=db.prepare('SELECT bio,level,xp FROM profiles WHERE user_id=?').get(u.id)||{bio:'',level:1,xp:0};
  const stats=db.prepare('SELECT COUNT(*) games,COALESCE(MAX(score),0) best FROM scores WHERE user_id=?').get(u.id);
  res.json({profile:{username:u.username,created_at:u.created_at,...p,...stats}});
 });
 app.get('/api/ultimate/friends',auth,limit,(req,res)=>{
  const rows=db.prepare("SELECT f.id,f.status,f.created_at,CASE WHEN f.requester_id=? THEN b.username ELSE a.username END username,CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END user_id,CASE WHEN f.addressee_id=? AND f.status='pending' THEN 1 ELSE 0 END incoming FROM friendships f JOIN users a ON a.id=f.requester_id JOIN users b ON b.id=f.addressee_id WHERE f.requester_id=? OR f.addressee_id=? ORDER BY f.created_at DESC LIMIT 100").all(me(req),me(req),me(req),me(req),me(req));
  res.json({friends:rows});
 });
 app.post('/api/ultimate/friends',auth,limit,(req,res)=>{
  const name=String(req.body.username||'').trim().slice(0,20),target=db.prepare('SELECT id FROM users WHERE username=? COLLATE NOCASE').get(name);
  if(!target||target.id===me(req))return res.status(400).json({error:'Spieler nicht gefunden.'});
  const existing=db.prepare('SELECT * FROM friendships WHERE (requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?)').get(me(req),target.id,target.id,me(req));
  if(existing){if(existing.status==='accepted')return res.status(409).json({error:'Ihr seid bereits befreundet.'});if(existing.requester_id===target.id){db.prepare("UPDATE friendships SET status='accepted' WHERE id=?").run(existing.id);return res.json({ok:true,accepted:true})}return res.status(409).json({error:'Anfrage bereits gesendet.'})}
  db.prepare('INSERT INTO friendships(requester_id,addressee_id,status,created_at) VALUES(?,?,?,?)').run(me(req),target.id,'pending',Date.now());
  res.status(201).json({ok:true});
 });
 app.post('/api/ultimate/friends/:id/accept',auth,limit,(req,res)=>{
  const r=db.prepare("UPDATE friendships SET status='accepted' WHERE id=? AND addressee_id=? AND status='pending'").run(Number(req.params.id),me(req));
  res.json({ok:r.changes===1});
 });
 app.delete('/api/ultimate/friends/:id',auth,limit,(req,res)=>{
  db.prepare('DELETE FROM friendships WHERE id=? AND (requester_id=? OR addressee_id=?)').run(Number(req.params.id),me(req),me(req));res.json({ok:true});
 });
 app.get('/api/ultimate/leaderboard',auth,limit,(req,res)=>{
  const game=String(req.query.game||'all').slice(0,30);
  const rows=game==='all'?db.prepare('SELECT u.username,MAX(s.score) score,COUNT(*) plays FROM scores s JOIN users u ON u.id=s.user_id GROUP BY s.user_id ORDER BY score DESC LIMIT 50').all():db.prepare('SELECT u.username,MAX(s.score) score,COUNT(*) plays FROM scores s JOIN users u ON u.id=s.user_id WHERE s.game=? GROUP BY s.user_id ORDER BY score DESC LIMIT 50').all(game);
  res.json({game,rows});
 });
 app.post('/api/ultimate/scores',auth,limit,(req,res)=>{
  const game=String(req.body.game||'').replace(/[^a-z0-9_-]/gi,'').slice(0,30),score=Number(req.body.score);
  if(!game||!Number.isSafeInteger(score)||score<0||score>1000000)return res.status(400).json({error:'Ungültiger Score.'});
  const now=Date.now();db.prepare('INSERT INTO scores(user_id,game,score,created_at) VALUES(?,?,?,?)').run(me(req),game,score,now);
  db.prepare('INSERT OR IGNORE INTO profiles(user_id,updated_at) VALUES(?,?)').run(me(req),now);
  const p=db.prepare('SELECT xp FROM profiles WHERE user_id=?').get(me(req));const xp=Math.min(10000000,p.xp+Math.min(100,Math.floor(score/10)+1));db.prepare('UPDATE profiles SET xp=?,level=? ,updated_at=? WHERE user_id=?').run(xp,Math.floor(xp/500)+1,now,me(req));
  res.status(201).json({ok:true,xp,level:Math.floor(xp/500)+1});
 });
 app.get('/api/ultimate/tournaments',auth,limit,(req,res)=>{
  const rows=db.prepare("SELECT t.id,t.title,t.game,t.starts_at,t.status,u.username owner,(SELECT COUNT(*) FROM tournament_players p WHERE p.tournament_id=t.id) players,EXISTS(SELECT 1 FROM tournament_players p WHERE p.tournament_id=t.id AND p.user_id=?) joined FROM tournaments t JOIN users u ON u.id=t.owner_id ORDER BY CASE t.status WHEN 'open' THEN 0 ELSE 1 END,t.starts_at LIMIT 50").all(me(req));
  res.json({tournaments:rows});
 });
 app.post('/api/ultimate/tournaments',auth,limit,(req,res)=>{
  const title=String(req.body.title||'').trim().slice(0,60),game=String(req.body.game||'arcade').replace(/[^a-z0-9_-]/gi,'').slice(0,30),starts=Number(req.body.startsAt||Date.now()+3600000);
  if(title.length<3||!game||!Number.isFinite(starts)||starts<Date.now()-60000||starts>Date.now()+31536000000)return res.status(400).json({error:'Titel oder Startzeit ungültig.'});
  const r=db.prepare('INSERT INTO tournaments(owner_id,title,game,starts_at,created_at) VALUES(?,?,?,?,?)').run(me(req),title,game,starts,Date.now());
  db.prepare('INSERT INTO tournament_players VALUES(?,?,?)').run(Number(r.lastInsertRowid),me(req),Date.now());
  res.status(201).json({ok:true,id:Number(r.lastInsertRowid)});
 });
 app.post('/api/ultimate/tournaments/:id/join',auth,limit,(req,res)=>{
  const t=db.prepare("SELECT id FROM tournaments WHERE id=? AND status='open'").get(Number(req.params.id));if(!t)return res.status(404).json({error:'Turnier nicht verfügbar.'});
  try{db.prepare('INSERT INTO tournament_players VALUES(?,?,?)').run(t.id,me(req),Date.now());res.json({ok:true})}catch{res.status(409).json({error:'Du bist bereits angemeldet.'})}
 });
 app.get('/api/ultimate/editor/games',auth,limit,(req,res)=>res.json({games:db.prepare('SELECT id,title,updated_at FROM user_games WHERE user_id=? ORDER BY updated_at DESC LIMIT 30').all(me(req))}));
 app.post('/api/ultimate/editor/games',auth,limit,(req,res)=>{
  const title=String(req.body.title||'Mein Spiel').trim().slice(0,60),html=String(req.body.html||'').slice(0,30000),css=String(req.body.css||'').slice(0,20000),js=String(req.body.js||'').slice(0,20000);
  if(!html||Buffer.byteLength(html+css+js)>70000)return res.status(400).json({error:'Projekt fehlt oder ist zu groß.'});
  const r=db.prepare('INSERT INTO user_games(user_id,title,html,css,js,updated_at) VALUES(?,?,?,?,?,?)').run(me(req),title,html,css,js,Date.now());res.status(201).json({id:Number(r.lastInsertRowid)});
 });
 app.put('/api/ultimate/editor/games/:id',auth,limit,(req,res)=>{
  const title=String(req.body.title||'Mein Spiel').trim().slice(0,60),html=String(req.body.html||''),css=String(req.body.css||''),js=String(req.body.js||'');
  if(Buffer.byteLength(html+css+js)>70000)return res.status(400).json({error:'Projekt zu groß.'});
  const r=db.prepare('UPDATE user_games SET title=?,html=?,css=?,js=?,updated_at=? WHERE id=? AND user_id=?').run(title,html,css,js,Date.now(),Number(req.params.id),me(req));if(!r.changes)return res.sendStatus(404);res.json({ok:true});
 });
 app.post('/api/ultimate/ai/generate',auth,aiLimit,async(req,res)=>{
  const prompt=String(req.body.prompt||'').trim().slice(0,1800);if(prompt.length<8)return res.status(400).json({error:'Bitte beschreibe dein Projekt genauer.'});
  try{const result=await ollama('/api/generate',{method:'POST',body:JSON.stringify({model:String(process.env.AI_CODE_MODEL||'qwen2.5-coder:7b'),stream:false,format:'json',prompt:'Erzeuge ein kleines Browsergame als JSON mit genau den Feldern title, html, css, js. Keine externen URLs, keine Netzwerkanfragen, keine Cookies oder localStorage. Das HTML ist ein Fragment für einen sandboxed iframe. Halte den Code kompakt. Nutzerwunsch: '+prompt})});const raw=JSON.parse(result.response||'{}');const out={title:String(raw.title||'KI-Spiel').slice(0,60),html:String(raw.html||'').slice(0,30000),css:String(raw.css||'').slice(0,20000),js:String(raw.js||'').slice(0,20000)};if(!out.html||Buffer.byteLength(out.html+out.css+out.js)>70000)throw new Error('Ungültige oder zu große KI-Antwort');res.json(out)}catch(e){res.status(503).json({error:'KI-Generator nicht verfügbar: '+String(e.message||e).slice(0,120)})}
 });
};