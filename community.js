'use strict';
const rateLimit=require('express-rate-limit');
const crypto=require('node:crypto');

module.exports=function mountCommunity(app,db,auth){
  db.exec(`
    CREATE TABLE IF NOT EXISTS player_profiles(
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      bio TEXT NOT NULL DEFAULT '',
      avatar TEXT NOT NULL DEFAULT '🎮',
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS friendships(
      id INTEGER PRIMARY KEY,
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted')),
      created_at INTEGER NOT NULL,
      UNIQUE(requester_id,addressee_id),
      CHECK(requester_id<>addressee_id)
    );
    CREATE TABLE IF NOT EXISTS player_xp(
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      xp INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS game_results(
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game_id TEXT NOT NULL,
      score INTEGER NOT NULL,
      xp_awarded INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS game_results_leaderboard ON game_results(created_at,user_id);
    CREATE TABLE IF NOT EXISTS tournaments(
      id TEXT PRIMARY KEY,
      host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      game_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'registration' CHECK(status IN ('registration','active','finished')),
      max_players INTEGER NOT NULL DEFAULT 16,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tournament_players(
      tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      score INTEGER NOT NULL DEFAULT 0,
      joined_at INTEGER NOT NULL,
      PRIMARY KEY(tournament_id,user_id)
    );
    CREATE TABLE IF NOT EXISTS community_games(
      id TEXT PRIMARY KEY,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      definition TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'public' CHECK(visibility IN ('public','private')),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
  const writeLimit=rateLimit({windowMs:60000,limit:30,standardHeaders:true,legacyHeaders:false});
  const aiLimit=rateLimit({windowMs:3600000,limit:5,standardHeaders:true,legacyHeaders:false});
  const safeUsername=s=>/^[a-zA-Z0-9_]{3,20}$/.test(s);
  const levelFor=xp=>Math.floor(Math.sqrt(Math.max(0,xp)/100))+1;
  const profile=(id)=>db.prepare(`SELECT u.id,u.username,COALESCE(p.bio,'') bio,COALESCE(p.avatar,'🎮') avatar,
    COALESCE(x.xp,0) xp,COALESCE(x.level,1) level,
    (SELECT COUNT(*) FROM friendships f WHERE f.status='accepted' AND (f.requester_id=u.id OR f.addressee_id=u.id)) friends
    FROM users u LEFT JOIN player_profiles p ON p.user_id=u.id LEFT JOIN player_xp x ON x.user_id=u.id WHERE u.id=?`).get(id);
  app.get('/api/community/profile/:username',auth,(req,res)=>{
    const u=db.prepare('SELECT id FROM users WHERE username=? COLLATE NOCASE').get(String(req.params.username).slice(0,20));
    if(!u)return res.sendStatus(404);
    const p=profile(u.id);
    const relation=db.prepare(`SELECT status,requester_id FROM friendships WHERE (requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?)`).get(req.user.id,u.id,u.id,req.user.id);
    res.json({profile:p,relation:relation?{status:relation.status,direction:relation.requester_id===req.user.id?'outgoing':'incoming'}:null});
  });
  app.put('/api/community/profile',auth,writeLimit,(req,res)=>{
    const bio=String(req.body.bio||'').trim().slice(0,160);
    const avatars=['🎮','👾','🚀','🐉','🦊','🐼','🤖','⭐','🔥','🌙','⚡','🎨'];
    const avatar=avatars.includes(req.body.avatar)?req.body.avatar:'🎮';
    db.prepare('INSERT INTO player_profiles(user_id,bio,avatar,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET bio=excluded.bio,avatar=excluded.avatar,updated_at=excluded.updated_at').run(req.user.id,bio,avatar,Date.now());
    res.json({profile:profile(req.user.id)});
  });
  app.get('/api/community/search',auth,(req,res)=>{
    const q=String(req.query.q||'').trim().replace(/[%_]/g,'').slice(0,20);
    if(q.length<2)return res.json({users:[]});
    const users=db.prepare(`SELECT u.username,COALESCE(p.avatar,'🎮') avatar,COALESCE(x.level,1) level FROM users u LEFT JOIN player_profiles p ON p.user_id=u.id LEFT JOIN player_xp x ON x.user_id=u.id WHERE u.username LIKE ? AND u.id<>? ORDER BY u.username LIMIT 12`).all('%'+q+'%',req.user.id);
    res.json({users});
  });
  app.post('/api/community/friends/:username',auth,writeLimit,(req,res)=>{
    const target=db.prepare('SELECT id FROM users WHERE username=? COLLATE NOCASE').get(String(req.params.username).slice(0,20));
    if(!target||target.id===req.user.id)return res.status(400).json({error:'Spieler nicht gefunden.'});
    const existing=db.prepare('SELECT * FROM friendships WHERE (requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?)').get(req.user.id,target.id,target.id,req.user.id);
    if(existing?.status==='accepted')return res.json({ok:true,status:'accepted'});
    if(existing&&existing.addressee_id===req.user.id){db.prepare("UPDATE friendships SET status='accepted' WHERE id=?").run(existing.id);return res.json({ok:true,status:'accepted'});}
    if(existing)return res.status(409).json({error:'Anfrage bereits gesendet.'});
    db.prepare('INSERT INTO friendships(requester_id,addressee_id,status,created_at) VALUES(?,?,?,?)').run(req.user.id,target.id,'pending',Date.now());
    res.status(201).json({ok:true,status:'pending'});
  });
  app.get('/api/community/friends',auth,(req,res)=>{
    const friends=db.prepare(`SELECT f.id,f.status,f.requester_id,CASE WHEN f.requester_id=? THEN 'outgoing' ELSE 'incoming' END direction,u.username,COALESCE(p.avatar,'🎮') avatar,COALESCE(x.level,1) level
      FROM friendships f JOIN users u ON u.id=CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END
      LEFT JOIN player_profiles p ON p.user_id=u.id LEFT JOIN player_xp x ON x.user_id=u.id
      WHERE f.requester_id=? OR f.addressee_id=? ORDER BY f.created_at DESC LIMIT 100`).all(req.user.id,req.user.id,req.user.id,req.user.id);
    res.json({friends});
  });
  app.delete('/api/community/friends/:id',auth,writeLimit,(req,res)=>{
    const id=Number(req.params.id);
    const r=db.prepare('DELETE FROM friendships WHERE id=? AND (requester_id=? OR addressee_id=?)').run(id,req.user.id,req.user.id);
    res.json({ok:r.changes>0});
  });
  app.get('/api/community/leaderboard',auth,(req,res)=>{
    const rows=db.prepare(`SELECT u.username,COALESCE(p.avatar,'🎮') avatar,COALESCE(x.xp,0) xp,COALESCE(x.level,1) level,
      (SELECT COUNT(*) FROM game_results g WHERE g.user_id=u.id) games
      FROM users u LEFT JOIN player_profiles p ON p.user_id=u.id LEFT JOIN player_xp x ON x.user_id=u.id
      ORDER BY xp DESC,u.username COLLATE NOCASE LIMIT 100`).all();
    res.json({leaderboard:rows});
  });
  app.post('/api/community/results',auth,writeLimit,(req,res)=>{
    const game=String(req.body.gameId||'').replace(/[^a-z0-9_-]/gi,'').slice(0,32);
    const score=Number(req.body.score);
    if(!game||!Number.isInteger(score)||score<0||score>100000)return res.status(400).json({error:'Ungültiges Ergebnis.'});
    const now=Date.now();
    const recent=db.prepare('SELECT COUNT(*) n FROM game_results WHERE user_id=? AND game_id=? AND created_at>?').get(req.user.id,game,now-30000).n;
    if(recent)return res.status(429).json({error:'Für dieses Spiel kannst du nur alle 30 Sekunden XP erhalten.'});
    const daily=db.prepare('SELECT COALESCE(SUM(xp_awarded),0) xp FROM game_results WHERE user_id=? AND created_at>?').get(req.user.id,now-86400000).xp;
    const xp=Math.max(0,Math.min(10,Math.floor(score/10),100-daily));
    const insert=db.prepare('INSERT INTO game_results(user_id,game_id,score,xp_awarded,created_at) VALUES(?,?,?,?,?)').run(req.user.id,game,score,xp,now);
    db.prepare('INSERT INTO player_xp(user_id,xp,level,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET xp=xp+excluded.xp,level=excluded.level,updated_at=excluded.updated_at').run(req.user.id,xp,levelFor(xp),now);
    const updatedXp=db.prepare('SELECT xp FROM player_xp WHERE user_id=?').get(req.user.id).xp+xp;
    db.prepare('UPDATE player_xp SET level=? WHERE user_id=?').run(levelFor(updatedXp),req.user.id);
    const p=profile(req.user.id);
    res.status(201).json({ok:true,resultId:Number(insert.lastInsertRowid),xpAwarded:xp,profile:p,note:'Casual-XP: Spielergebnisse werden vom Client gemeldet und sind nicht cheat-sicher.'});
  });
  app.get('/api/community/tournaments',auth,(req,res)=>{
    const tournaments=db.prepare(`SELECT t.id,t.title,t.game_id gameId,t.status,t.max_players maxPlayers,t.created_at createdAt,u.username host,
      (SELECT COUNT(*) FROM tournament_players tp WHERE tp.tournament_id=t.id) players,
      EXISTS(SELECT 1 FROM tournament_players tp WHERE tp.tournament_id=t.id AND tp.user_id=?) joined
      FROM tournaments t JOIN users u ON u.id=t.host_id ORDER BY CASE t.status WHEN 'registration' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,t.created_at DESC LIMIT 50`).all(req.user.id);
    res.json({tournaments});
  });
  app.post('/api/community/tournaments',auth,writeLimit,(req,res)=>{
    const title=String(req.body.title||'').trim().slice(0,60),game=String(req.body.gameId||'').replace(/[^a-z0-9_-]/gi,'').slice(0,32),max=Math.max(2,Math.min(64,Number(req.body.maxPlayers)||16));
    if(title.length<3||!game)return res.status(400).json({error:'Titel und Spiel sind erforderlich.'});
    const id=crypto.randomBytes(8).toString('hex'),now=Date.now();
    db.prepare('INSERT INTO tournaments(id,host_id,title,game_id,max_players,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(id,req.user.id,title,game,max,now,now);
    db.prepare('INSERT INTO tournament_players(tournament_id,user_id,joined_at) VALUES(?,?,?)').run(id,req.user.id,now);
    res.status(201).json({id,title,status:'registration'});
  });
  app.post('/api/community/tournaments/:id/join',auth,writeLimit,(req,res)=>{
    const t=db.prepare('SELECT * FROM tournaments WHERE id=?').get(req.params.id);
    if(!t)return res.sendStatus(404);
    if(t.status!=='registration')return res.status(409).json({error:'Anmeldung ist geschlossen.'});
    const count=db.prepare('SELECT COUNT(*) n FROM tournament_players WHERE tournament_id=?').get(t.id).n;
    if(count>=t.max_players)return res.status(409).json({error:'Turnier ist voll.'});
    db.prepare('INSERT OR IGNORE INTO tournament_players(tournament_id,user_id,joined_at) VALUES(?,?,?)').run(t.id,req.user.id,Date.now());
    res.json({ok:true});
  });
  app.post('/api/community/tournaments/:id/status',auth,writeLimit,(req,res)=>{
    const t=db.prepare('SELECT * FROM tournaments WHERE id=?').get(req.params.id);
    if(!t)return res.sendStatus(404);
    if(t.host_id!==req.user.id)return res.sendStatus(403);
    const status=String(req.body.status||'');
    if(!['active','finished'].includes(status)||t.status==='finished')return res.status(400).json({error:'Ungültiger Turnierstatus.'});
    db.prepare('UPDATE tournaments SET status=?,updated_at=? WHERE id=?').run(status,Date.now(),t.id);
    res.json({ok:true,status});
  });
  app.post('/api/community/tournaments/:id/score',auth,writeLimit,(req,res)=>{
    const t=db.prepare('SELECT * FROM tournaments WHERE id=?').get(req.params.id);
    if(!t||t.status!=='active')return res.status(404).json({error:'Turnier nicht aktiv.'});
    const member=db.prepare('SELECT 1 FROM tournament_players WHERE tournament_id=? AND user_id=?').get(t.id,req.user.id);
    const score=Number(req.body.score);
    if(!member||!Number.isInteger(score)||score<0||score>100000)return res.status(400).json({error:'Ungültige Teilnahme oder Punktzahl.'});
    db.prepare('UPDATE tournament_players SET score=MAX(score,?) WHERE tournament_id=? AND user_id=?').run(score,t.id,req.user.id);
    res.json({ok:true});
  });
  app.get('/api/community/tournaments/:id',auth,(req,res)=>{
    const t=db.prepare('SELECT t.id,t.title,t.game_id gameId,t.status,t.max_players maxPlayers,u.username host FROM tournaments t JOIN users u ON u.id=t.host_id WHERE t.id=?').get(req.params.id);
    if(!t)return res.sendStatus(404);
    const players=db.prepare('SELECT u.username,tp.score,COALESCE(p.avatar,\'🎮\') avatar FROM tournament_players tp JOIN users u ON u.id=tp.user_id LEFT JOIN player_profiles p ON p.user_id=u.id WHERE tp.tournament_id=? ORDER BY tp.score DESC,tp.joined_at').all(t.id);
    res.json({tournament:t,players});
  });
  const allowedTypes=new Set(['clicker','quiz','math','memory','reaction','word','sequence','target','choice','survival']);
  app.get('/api/community/games',auth,(req,res)=>{
    const games=db.prepare(`SELECT g.id,g.title,g.description,g.definition,u.username owner FROM community_games g JOIN users u ON u.id=g.owner_id WHERE g.visibility='public' OR g.owner_id=? ORDER BY g.updated_at DESC LIMIT 100`).all(req.user.id).map(g=>({...g,definition:JSON.parse(g.definition)}));
    res.json({games});
  });
  app.post('/api/community/games',auth,writeLimit,(req,res)=>{
    const title=String(req.body.title||'').trim().slice(0,50),description=String(req.body.description||'').trim().slice(0,180),definition=req.body.definition;
    if(title.length<3||!definition||typeof definition!=='object'||Array.isArray(definition)||!allowedTypes.has(definition.type)||JSON.stringify(definition).length>4000)return res.status(400).json({error:'Ungültige Spielvorlage. Erlaubt sind sichere Spieltypen, keine ausführbaren Skripte.'});
    const id=crypto.randomBytes(8).toString('hex'),now=Date.now(),visibility=req.body.visibility==='private'?'private':'public';
    db.prepare('INSERT INTO community_games(id,owner_id,title,description,definition,visibility,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').run(id,req.user.id,title,description,JSON.stringify(definition),visibility,now,now);
    res.status(201).json({id,title,visibility});
  });
  app.get('/api/community/generate',auth,(req,res)=>res.status(405).json({error:'POST verwenden.'}));
  app.post('/api/community/generate',auth,aiLimit,async(req,res)=>{
    const prompt=String(req.body.prompt||'').trim().slice(0,1800);
    const model=String(req.body.model||process.env.AI_CODE_MODEL||'qwen2.5-coder:7b').trim().slice(0,100);
    if(prompt.length<12)return res.status(400).json({error:'Beschreibe dein Projekt etwas genauer.'});
    const base=String(process.env.OLLAMA_URL||'http://127.0.0.1:11434').replace(/\/$/,'');
    try{
      const tags=await fetch(base+'/api/tags',{signal:AbortSignal.timeout(10000)}).then(r=>{if(!r.ok)throw Error('Ollama nicht erreichbar');return r.json()});
      if(!(tags.models||[]).some(m=>m.name===model))return res.status(400).json({error:'Das angegebene Modell ist nicht installiert.'});
      const system='Du bist ein Projektgenerator. Gib ausschließlich valides JSON zurück: {"name":"...","description":"...","files":[{"path":"README.md","content":"..."}]}. Maximal 8 Dateien, Pfade nur aus Buchstaben, Zahlen, Punkt, Unterstrich, Bindestrich und Schrägstrich; keine absoluten Pfade, keine .. Segmente, keine Geheimnisse, keine Installations- oder Ausführungsanweisungen. Erzeuge nur Quelltext als Vorschlag, führe nichts aus.';
      const response=await fetch(base+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(90000),body:JSON.stringify({model,stream:false,format:'json',messages:[{role:'system',content:system},{role:'user',content:prompt}],options:{temperature:0.2}})});
      if(!response.ok)throw Error('Ollama HTTP '+response.status);
      const data=await response.json(),raw=String(data.message?.content||'');
      const draft=JSON.parse(raw);
      if(!draft||!Array.isArray(draft.files)||draft.files.length>8)throw Error('Ungültiges Projektformat');
      const files=draft.files.map(f=>{const p=String(f.path||'');if(!p||p.length>120||p.startsWith('/')||p.split('/').some(s=>!s||s==='.'||s==='..'||!/^[a-zA-Z0-9._-]+$/.test(s))||typeof f.content!=='string'||Buffer.byteLength(f.content)>50000)throw Error('Unsicherer Dateipfad oder Dateiinhalt');return{path:p,content:f.content}});
      res.json({name:String(draft.name||'Neues Projekt').slice(0,50),description:String(draft.description||'').slice(0,240),files,applied:false,notice:'Nur Vorschau. Dateien werden nicht automatisch gespeichert oder ausgeführt.'});
    }catch(e){res.status(503).json({error:'Projektgenerator fehlgeschlagen: '+String(e.message||e).slice(0,140)})}
  });
};
