(()=>{'use strict';
const games=[
['Neon Dodge','ARCADE','🚀','Weiche den roten Blöcken aus.','Pfeiltasten / WASD','dodge'],
['Star Blaster','SHOOTER','👾','Schieß die Gegner ab und überlebe.','← → bewegen · Leertaste schießen','shooter'],
['Brick Breaker','KLASSIKER','🧱','Zerstöre alle Steine mit dem Ball.','Maus / ← →','breakout'],
['Snake X','ARCADE','🐍','Sammle Energie und werde länger.','Pfeiltasten / WASD','snake'],
['Neon Pong','SPORT','🏓','Halte den Ball im Spiel.','Maus oder ↑ ↓','pong'],
['Flappy Rocket','SKILL','🪽','Flieg durch die Lücken.','Leertaste / Tippen','flappy'],
['Memory Matrix','PUZZLE','🧠','Finde alle passenden Kartenpaare.','Maus / Tippen','memory'],
['Reaction Rush','SKILL','⚡','Reagiere, sobald das Signal grün wird.','Leertaste / Tippen','reaction'],
['2048 Blitz','PUZZLE','🔢','Verbinde gleiche Zahlen bis 2048.','Pfeiltasten / WASD','merge'],
['Maze Runner','PUZZLE','🌀','Finde den Ausgang des Labyrinths.','Pfeiltasten / WASD','maze'],
['Space Invaders','SHOOTER','🛸','Verteidige die Erde gegen die Armada.','← → · Leertaste','invaders'],
['Meteor Storm','SURVIVAL','☄️','Überlebe den Meteoritenhagel.','Pfeiltasten / WASD','meteor'],
['Fruit Catch','CASUAL','🍉','Fang Früchte und lass Bomben fallen.','← → / Maus','catch'],
['Stack Tower','SKILL','🏗️','Staple die Blöcke so genau wie möglich.','Leertaste / Tippen','stack'],
['Orbit Defender','ARCADE','🪐','Umlaufbahn wechseln und Gefahren meiden.','← → / A D','orbit'],
['Color Switch','SKILL','🎨','Triff nur Hindernisse deiner Farbe.','Leertaste / Tippen','color'],
['Math Sprint','PUZZLE','➗','Löse Aufgaben gegen die Zeit.','Zahlentasten','math'],
['Target Click','AIM','🎯','Triff Ziele, bevor sie verschwinden.','Maus / Tippen','target'],
['Lunar Lander','SIMULATION','🌕','Lande sanft auf der Plattform.','← → drehen · ↑ Schub','lander'],
['Pixel Racer','RACING','🏎️','Weiche dem Verkehr aus und rase weit.','← → / A D','racer']
];
const $=id=>document.getElementById(id), canvas=$('gameCanvas'),ctx=canvas.getContext('2d');
let selected=0,active=false,score=0,best=0,frame=0,last=0,raf=0,entities=[],player={},keys={},pointer={x:400,y:400,down:false},timer=0,wait=0,mem=[],mathAnswer=0,maze=[],mazePos={x:0,y:0},stackWidth=190,stackDir=1,orbAngle=0,gameOver=false;
const W=800,H=500,rand=(a,b)=>a+Math.random()*(b-a),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function text(t,x,y,size=20,color='#effaff',align='center'){ctx.fillStyle=color;ctx.font='700 '+size+'px system-ui';ctx.textAlign=align;ctx.fillText(t,x,y)}
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
function circle(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()}
function bg(){rect(0,0,W,H,'#07101e');ctx.strokeStyle='#142944';ctx.lineWidth=1;for(let x=0;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}for(let y=0;y<H;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}for(let i=0;i<35;i++)circle((i*137+frame*.15)%W,(i*71)%H,1,'#426080')}
function hud(){text(games[selected][0],18,30,15,'#65e4e9','left');text('SCORE  '+score,780,30,15,'#a9baff','right');text('BEST  '+best,780,52,10,'#7f94b2','right')}
function end(msg='RUN OVER'){active=false;gameOver=true;cancelAnimationFrame(raf);best=Math.max(best,score);localStorage.setItem('neonArcadeBest'+selected,best);$('overlayTitle').textContent=msg;$('overlayText').textContent='Punkte: '+score+' · Bestwert: '+best;$('startGame').textContent='NOCHMAL SPIELEN →';$('gameOverlay').hidden=false}
function add(x,y,vx,vy,r=14,type='bad'){entities.push({x,y,vx,vy,r,type,born:frame})}
function reset(){
cancelAnimationFrame(raf);active=true;gameOver=false;score=0;frame=0;timer=0;wait=0;entities=[];keys={};player={x:W/2,y:H-65,vx:0,vy:0,r:15};mem=[];stackWidth=190;stackDir=1;orbAngle=0;mazePos={x:0,y:0};
if(games[selected][5]==='memory'){let vals=[1,1,2,2,3,3,4,4,5,5,6,6];vals.sort(()=>Math.random()-.5);mem=vals.map((v,i)=>({v,show:false,done:false,x:155+(i%4)*165,y:130+Math.floor(i/4)*125}));}
if(games[selected][5]==='maze'){maze=Array.from({length:10},()=>Array.from({length:16},()=>Math.random()<.22?1:0));maze[0][0]=maze[9][15]=0;}
$('gameOverlay').hidden=true;last=performance.now();raf=requestAnimationFrame(loop);
}
function move(){let g=games[selected][5];if(g==='dodge'||g==='shooter'||g==='racer'||g==='catch'||g==='invaders'){player.x=clamp(player.x+((keys.ArrowRight||keys.d||pointer.x>player.x+25&&pointer.down)?5:0)-((keys.ArrowLeft||keys.a||pointer.x<player.x-25&&pointer.down)?5:0),25,W-25)}else if(g==='pong'){player.y=clamp((keys.ArrowDown?player.y+6:0)-(keys.ArrowUp?6:0)+(pointer.down?(pointer.y-player.y)*.18:0),45,H-45)}}
function loop(now){if(!active)return;let dt=Math.min(32,now-last);last=now;frame++;timer+=dt;let g=games[selected][5];bg();move();
if(g==='dodge'||g==='meteor'||g==='racer'||g==='catch'){
 if(frame%Math.max(14,48-Math.floor(score/3))===0)add(rand(30,770),-20,rand(-1.3,1.3),rand(3,6),g==='meteor'?rand(12,25):14,g==='catch'?(Math.random()<.18?'bomb':'fruit'):'bad');
 for(let e of entities){e.x+=e.vx;e.y+=e.vy;circle(e.x,e.y,e.r,e.type==='fruit'?'#65e6a8':e.type==='bomb'?'#fa547c':'#ff5e76');if(Math.hypot(e.x-player.x,e.y-player.y)<e.r+player.r){if(e.type==='fruit'){score+=2;e.y=600}else end()}}
 entities=entities.filter(e=>e.y<540);rect(player.x-17,H-65,34,32,g==='racer'?'#60dcff':'#8c8cff');text('▲',player.x,H-43,21,'#081426');if(frame%60===0)score++;
}else if(g==='shooter'||g==='invaders'){
 if(frame%55===0)for(let i=0;i<5;i++)add(90+i*155,-10,0,2.4,15,'enemy');
 if(keys[' ']&&frame%9===0)add(player.x,H-95,0,-8,5,'shot');
 for(let e of entities){e.y+=e.vy;if(e.type==='shot'){for(let q of entities)if(q.type==='enemy'&&Math.hypot(e.x-q.x,e.y-q.y)<19){q.y=600;e.y=-20;score+=2}}else circle(e.x,e.y,e.r,'#ff6487')}
 entities=entities.filter(e=>e.y>-20&&e.y<H+20);rect(player.x-18,H-70,36,22,'#60dbe8');if(entities.some(e=>e.type==='enemy'&&e.y>H-90))end();if(frame%100===0)score++;
}else if(g==='breakout'){
 if(!player.ball){player.ball={x:W/2,y:H-100,vx:4,vy:-4};entities=Array.from({length:5},(_,r)=>Array.from({length:10},(_,c)=>({x:48+c*71,y:70+r*30,alive:true}))).flat()}
 let b=player.ball;b.x+=b.vx;b.y+=b.vy;if(b.x<10||b.x>790)b.vx*=-1;if(b.y<10)b.vy*=-1;let px=clamp(pointer.down?pointer.x:player.x,60,740);player.x=px;rect(px-55,H-55,110,13,'#5ce1e6');if(b.y>H-70&&b.y<H-35&&Math.abs(b.x-px)<65)b.vy=-Math.abs(b.vy);for(let e of entities)if(e.alive&&b.x>e.x&&b.x<e.x+62&&b.y>e.y&&b.y<e.y+20){e.alive=false;b.vy*=-1;score++}for(let e of entities)if(e.alive)rect(e.x,e.y,62,18,'#8f83ff');circle(b.x,b.y,8,'#fff');if(b.y>H)end('Ball verloren');if(score>=50)end('Level geschafft!');
}else if(g==='snake'){
 if(frame%9===0){let s=player.snake||(player.snake=[{x:10,y:10}]);let dir=player.dir||{x:1,y:0};let h={x:s[0].x+dir.x,y:s[0].y+dir.y};if(h.x<0||h.y<0||h.x>=40||h.y>=25||s.some(p=>p.x===h.x&&p.y===h.y))end();s.unshift(h);if(!player.food)player.food={x:rand(2,38)|0,y:rand(2,23)|0};if(h.x===player.food.x&&h.y===player.food.y){score++;player.food=null}else s.pop();for(let p of s)rect(p.x*20,p.y*20,18,18,'#58e2ad');if(player.food)circle(player.food.x*20+10,player.food.y*20+10,7,'#ff698c')}
}else if(g==='pong'){
 let ball=player.ball||(player.ball={x:W/2,y:H/2,vx:4,vy:3});ball.x+=ball.vx;ball.y+=ball.vy;if(ball.y<8||ball.y>492)ball.vy*=-1;rect(30,player.y-48,12,96,'#5ce1e6');let ai=clamp(ball.y,50,450);rect(758,ai-48,12,96,'#8b7bff');if(ball.x<50&&Math.abs(ball.y-player.y)<55){ball.vx=Math.abs(ball.vx)*1.06;score++}if(ball.x>750&&Math.abs(ball.y-ai)<55)ball.vx=-Math.abs(ball.vx);if(ball.x<0||ball.x>800){end();}circle(ball.x,ball.y,9,'#fff');
}else if(g==='flappy'){
 player.vy=(player.vy||0)+.28;player.y+=player.vy;if(frame%100===0)add(850,rand(90,240),-3.5,0,0,'pipe');for(let e of entities){e.x+=e.vx;rect(e.x,0,45,e.y-70,'#65dda8');rect(e.x,e.y+80,45,H,'#65dda8');if(player.x+10>e.x&&player.x-10<e.x+45&&(player.y<e.y-70||player.y>e.y+80))end()}entities=entities.filter(e=>e.x>-50);circle(player.x,player.y,13,'#ffe178');if(player.y<0||player.y>H)end();if(frame%100===0)score++;
}else if(g==='memory'){
 for(let c of mem){rect(c.x-53,c.y-42,106,84,c.done?'#17664f':c.show?'#324d7b':'#1a2c46');text(c.done?'✓':c.show?String(c.v):'?',c.x,c.y+10,28)}
 if(mem.filter(c=>c.done).length===12){score=12;end('Perfekt!')}
}else if(g==='reaction'){
 if(!player.phase)player.phase='wait';if(player.phase==='wait'){text('WARTEN …',400,235,35,'#ffc66d');if(timer>rand(1800,3900)){player.phase='go';timer=0}}else if(player.phase==='go'){rect(220,140,360,200,'#20bd83');text('JETZT!',400,245,40,'#061b1b');text('Leertaste / Tippen',400,285,16,'#061b1b')}
}else if(g==='merge'){
 if(!player.grid)player.grid=Array.from({length:4},()=>[0,0,0,0]);if(frame===1){spawnTile()}for(let r=0;r<4;r++)for(let c=0;c<4;c++){let v=player.grid[r][c];rect(190+c*106,65+r*106,98,98,v?'#365f91':'#17263d');if(v)text(v,239+c*106,126+r*106,25,v>128?'#fff':'#c6f7ff')}
 text('Pfeiltasten zum Verschieben',400,480,13,'#9bb2d0');
}else if(g==='maze'){
 for(let r=0;r<10;r++)for(let c=0;c<16;c++){rect(c*50,r*50,49,49,maze[r][c]?'#344664':'#101d30')}rect(0,0,50,50,'#49d6aa');rect(750,450,50,50,'#ffcf6a');circle(mazePos.x*50+25,mazePos.y*50+25,15,'#fff');if(mazePos.x===15&&mazePos.y===9)end('Ausgang gefunden!');
}else if(g==='stack'){
 let width=stackWidth;let x=clamp(pointer.down?pointer.x-400+400:400+Math.sin(frame/18)*150,0,800-width);rect(x,H-80,width,22,'#5ce1e6');for(let i=0;i<score;i++)rect(400-stackWidth/2,H-105-i*23,stackWidth,20,'#9182ff');text('KLICK / LEERTASTE ZUM STAPELN',400,80,17);player.stackX=x;
}else if(g==='orbit'){
 orbAngle+=.035;let cx=400,cy=250;circle(cx,cy,34,'#8b7dff');ctx.strokeStyle='#355070';ctx.beginPath();ctx.arc(cx,cy,150,0,7);ctx.stroke();let px=cx+Math.cos(orbAngle)*150,py=cy+Math.sin(orbAngle)*150;circle(px,py,13,'#5ce1e6');if(frame%90===0)add(cx+Math.cos(rand(0,6.28))*150,cy+Math.sin(rand(0,6.28))*150,0,0,16,'hazard');for(let e of entities){circle(e.x,e.y,e.r,'#ff6284');if(Math.hypot(e.x-px,e.y-py)<28)end()}if(frame%60===0)score++;
}else if(g==='color'){
 let col=['#f45c87','#5ce1e6','#ffc95c'][Math.floor(frame/100)%3];text('FARBE TREFFEN',400,90,25);circle(400,250,70,col);text('TIPPE / LEERTASTE',400,390,16);if(frame%100===0)score++;
}else if(g==='math'){
 if(!player.question||timer>4500){let a=rand(1,20)|0,b=rand(1,15)|0;mathAnswer=a+b;player.question=a+' + '+b+' = ?';timer=0}text(player.question,400,220,48,'#fff');text('Antwort mit Zahlentasten',400,275,17,'#9bb2d0');text('Richtig: '+score,400,340,20,'#5ce1e6');
}else if(g==='target'){
 if(frame%42===0)add(rand(50,750),rand(70,430),0,0,rand(14,26),'target');for(let e of entities){circle(e.x,e.y,e.r,'#ff668d');circle(e.x,e.y,e.r*.5,'#fff')}entities=entities.filter(e=>frame-e.born<80);if(frame%60===0)score++;
}else if(g==='lander'){
 player.vy=(player.vy||0)+.045;player.y+=player.vy;if(keys.ArrowUp||keys.w)player.vy-=.14;if(keys.ArrowLeft)player.x-=2;if(keys.ArrowRight)player.x+=2;rect(310,H-35,180,10,'#8ee1b8');circle(player.x,player.y,12,'#fff');if(player.y>H-48){if(Math.abs(player.x-400)<90&&player.vy<2)end('Sanft gelandet!');else end('Absturz!')}if(frame%60===0)score++;
}
hud();raf=requestAnimationFrame(loop)}
function spawnTile(){let empty=[];for(let r=0;r<4;r++)for(let c=0;c<4;c++)if(!player.grid[r][c])empty.push([r,c]);if(empty.length){let [r,c]=empty[Math.random()*empty.length|0];player.grid[r][c]=Math.random()<.9?2:4}}
function start(){if(games[selected][5]==='reaction'&&player.phase==='go'){score=Math.max(1,Math.round(timer));end('Reaktion: '+score+' ms');return}reset()}
function choose(i){selected=i;best=Number(localStorage.getItem('neonArcadeBest'+i)||0);$('gameTitle').textContent=games[i][0];$('gameCategory').textContent=games[i][1]+' · '+String(i+1).padStart(2,'0')+' / 20';$('gameHint').textContent='Steuerung: '+games[i][4];$('overlayTitle').textContent=games[i][0];$('overlayText').textContent=games[i][3];$('startGame').textContent='SPIEL STARTEN →';$('gameOverlay').hidden=false;active=false;cancelAnimationFrame(raf);player={};entities=[];score=0;bg();hud();document.querySelectorAll('.arc-game').forEach((el,j)=>el.classList.toggle('active',j===i))}
function renderList(q=''){let list=$('gameList');list.innerHTML='';games.forEach((g,i)=>{if(!g[0].toLowerCase().includes(q.toLowerCase())&&!g[1].toLowerCase().includes(q.toLowerCase()))return;let b=document.createElement('button');b.className='arc-game'+(i===selected?' active':'');b.innerHTML='<span class="arc-emoji">'+g[2]+'</span><span><b>'+g[0]+'</b><small>'+g[1]+'</small></span>';b.addEventListener('click',()=>choose(i));list.appendChild(b)})}
$('startGame').addEventListener('click',start);$('restartGame').addEventListener('click',reset);$('gameSearch').addEventListener('input',e=>renderList(e.target.value));$('fullscreenGame').addEventListener('click',()=>{let el=$('canvasWrap');if(document.fullscreenElement)document.exitFullscreen?.();else el.requestFullscreen?.()});
window.addEventListener('keydown',e=>{keys[e.key]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();let g=games[selected][5];if(g==='snake'&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(e.key)){let dirs={ArrowUp:[0,-1],w:[0,-1],ArrowDown:[0,1],s:[0,1],ArrowLeft:[-1,0],a:[-1,0],ArrowRight:[1,0],d:[1,0]};let [x,y]=dirs[e.key];if(!(player.dir&&player.dir.x===-x&&player.dir.y===-y))player.dir={x,y}}
if(g==='merge'&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){let grid=player.grid||Array.from({length:4},()=>[0,0,0,0]);let rows=grid.map(r=>r.slice());for(let i=0;i<4;i++){let line=e.key==='ArrowLeft'?rows[i]:e.key==='ArrowRight'?rows[i].slice().reverse():rows.map(r=>r[i]);line=line.filter(Boolean);for(let j=0;j<line.length-1;j++)if(line[j]===line[j+1]){line[j]*=2;score+=line[j];line.splice(j+1,1)}while(line.length<4)line.push(0);if(e.key==='ArrowRight')line.reverse();if(e.key==='ArrowUp'||e.key==='ArrowDown'){if(e.key==='ArrowDown')line.reverse();for(let j=0;j<4;j++)rows[j][i]=line[j]}else rows[i]=line}player.grid=rows;spawnTile()}
if(g==='maze'){let d={ArrowUp:[0,-1],w:[0,-1],ArrowDown:[0,1],s:[0,1],ArrowLeft:[-1,0],a:[-1,0],ArrowRight:[1,0],d:[1,0]}[e.key];if(d){let nx=clamp(mazePos.x+d[0],0,15),ny=clamp(mazePos.y+d[1],0,9);if(!maze[ny][nx])mazePos={x:nx,y:ny}}}
if(g==='math'&&/^[0-9]$/.test(e.key)){if(Number(e.key)===mathAnswer){score++;player.question=null;timer=5000}else{score=Math.max(0,score-1)}}
if(g==='stack'&&e.key===' '){score++;stackWidth=Math.max(30,stackWidth-4);if(stackWidth<=32)end('Turm gemeistert!')}
if(g==='flappy'&&e.key===' ')player.vy=-6;
if(g==='reaction'&&player.phase==='go'){score=Math.round(timer);end('Reaktion: '+score+' ms')}
if(g==='color'&&e.key===' ')score++;
});
window.addEventListener('keyup',e=>keys[e.key]=false);
function pos(e){let r=canvas.getBoundingClientRect();pointer.x=(e.clientX-r.left)*W/r.width;pointer.y=(e.clientY-r.top)*H/r.height}
canvas.addEventListener('pointermove',pos);canvas.addEventListener('pointerdown',e=>{pos(e);pointer.down=true;let g=games[selected][5];if(g==='memory'){let c=mem.find(c=>Math.abs(c.x-pointer.x)<53&&Math.abs(c.y-pointer.y)<42&&!c.done&&!c.show);if(c){c.show=true;let open=mem.filter(m=>m.show&&!m.done);if(open.length===2){if(open[0].v===open[1].v){open.forEach(m=>m.done=true);score++}else setTimeout(()=>open.forEach(m=>m.show=false),650)}}}if(g==='target'){let hit=entities.findIndex(e=>Math.hypot(e.x-pointer.x,e.y-pointer.y)<e.r+5);if(hit>=0){entities.splice(hit,1);score+=2}}if(g==='stack'){score++;stackWidth=Math.max(30,stackWidth-5);if(stackWidth<=32)end('Turm gemeistert!')}if(g==='reaction'){if(player.phase==='wait')end('Zu früh!');else if(player.phase==='go'){score=Math.round(timer);end('Reaktion: '+score+' ms')}}if(g==='flappy')player.vy=-6;if(g==='color')score++});window.addEventListener('pointerup',()=>pointer.down=false);
renderList();choose(0);
})();