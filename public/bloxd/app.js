(()=>{'use strict';
const games={
bloxd:{title:'Bloxd.io',description:'Voxel-Sandbox mit Parkour, Bauen und Multiplayer-Modi.',src:'https://www.crazygames.com/embed/bloxdhop-io',page:'https://www.crazygames.com/game/bloxdhop-io'},
miniblox:{title:'Miniblox',description:'Voxel-Welten, Survival und schnelle Multiplayer-Minispiele.',src:'https://www.crazygames.com/embed/miniblox',page:'https://www.crazygames.com/game/miniblox'},
kour:{title:'Kour.io',description:'Schneller Multiplayer-FPS mit verschiedenen Arenen.',src:'https://www.crazygames.com/embed/kour-io',page:'https://www.crazygames.com/game/kour-io'},
shell:{title:'Shell Shockers',description:'Online-Ego-Shooter mit schnellen Arena-Matches.',src:'https://www.crazygames.com/embed/shellshockersio',page:'https://www.crazygames.com/game/shellshockersio'},
smash:{title:'Smash Karts',description:'3D-Kart-Arena mit Online-Multiplayer und Power-ups.',src:'https://www.crazygames.com/embed/smash-karts',page:'https://www.crazygames.com/game/smash-karts'},
ships:{title:'Ships 3D',description:'Steuere ein Schiff und kämpfe in einer 3D-Onlinewelt.',src:'https://www.crazygames.com/embed/ships-3d',page:'https://www.crazygames.com/game/ships-3d'},
tanks:{title:'Tanks 3D',description:'Mehrspieler-Panzerschlachten in einer 3D-Arena.',src:'https://www.crazygames.com/embed/tanks-3d',page:'https://www.crazygames.com/game/tanks-3d'},
fortzone:{title:'Fortzone Battle Royale',description:'Battle Royale mit großen 3D-Karten und Online-Gegnern.',src:'https://www.crazygames.com/embed/fortzone-battle-royale',page:'https://www.crazygames.com/game/fortzone-battle-royale'}
};
const frame=document.getElementById('game-frame'),title=document.getElementById('game-title'),desc=document.getElementById('game-description'),external=document.getElementById('open-external'),full=document.getElementById('fullscreen'),reload=document.getElementById('reload'),hint=document.getElementById('embed-hint');
let selected='bloxd';
function select(id){const g=games[id];if(!g)return;selected=id;document.querySelectorAll('[data-game]').forEach(b=>b.classList.toggle('active',b.dataset.game===id));title.textContent=g.title;desc.textContent=g.description;frame.title=g.title+' Browsergame';external.href=g.page;if(frame.getAttribute('src')!==g.src)frame.src=g.src;hint.textContent='Lade '+g.title+' vom Spieleanbieter. Wenn der Player leer bleibt oder das Einbetten blockiert wird, nutze „Extern öffnen“.'}
document.querySelectorAll('[data-game]').forEach(b=>b.addEventListener('click',()=>select(b.dataset.game)));
reload.addEventListener('click',()=>{const g=games[selected];frame.src='about:blank';requestAnimationFrame(()=>{frame.src=g.src});hint.textContent='Spiel wird neu geladen …'});
full.addEventListener('click',()=>{if(frame.requestFullscreen)frame.requestFullscreen().catch(()=>window.open(external.href,'_blank','noopener'));else window.open(external.href,'_blank','noopener')});
})();