const c=document.querySelector('canvas'),x=c.getContext('2d'),label=document.querySelector('#score'),difficulty=document.querySelector('#difficulty');
let py=165,cy=165,bx=350,by=210,vx=4,vy=2,me=0,ai=0,run=true;
const levels={easy:{speed:2.1,react:.035,error:48},normal:{speed:3.3,react:.065,error:26},hard:{speed:4.7,react:.105,error:12},expert:{speed:6.1,react:.16,error:2}};
function reset(){py=165;cy=165;bx=350;by=210;const dir=Math.random()<.5?-1:1;vx=4*dir;vy=(Math.random()*2+1)*(Math.random()<.5?-1:1);run=true}
function frame(){
 x.fillStyle='#101b2b';x.fillRect(0,0,700,420);x.setLineDash([9,12]);x.strokeStyle='#52657b';x.beginPath();x.moveTo(350,0);x.lineTo(350,420);x.stroke();x.setLineDash([]);
 x.fillStyle='white';x.fillRect(18,py,12,90);x.fillRect(670,cy,12,90);x.beginPath();x.arc(bx,by,9,0,7);x.fill();
 x.font='28px system-ui';x.textAlign='center';x.fillText(me+'     '+ai,350,42);label.textContent='Du '+me+' : '+ai+' CPU';
 if(run){const d=levels[difficulty.value]||levels.normal,target=by-45+(Math.random()-.5)*d.error;cy+=Math.max(-d.speed,Math.min(d.speed,(target-cy)*d.react*8));cy=Math.max(0,Math.min(330,cy));bx+=vx;by+=vy;
 if(by<9||by>411)vy*=-1;
 if(bx<30&&by>py&&by<py+90){vx=Math.abs(vx)*1.045;vy+=(by-(py+45))*.085;bx=30}
 if(bx>660&&by>cy&&by<cy+90){vx=-Math.abs(vx)*1.045;vy+=(by-(cy+45))*.085;bx=660}
 if(bx<0){ai++;reset()}if(bx>700){me++;reset()}
 }requestAnimationFrame(frame)
}
document.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key.toLowerCase()==='w')py=Math.max(0,py-28);if(e.key==='ArrowDown'||e.key.toLowerCase()==='s')py=Math.min(330,py+28)});
c.addEventListener('pointermove',e=>{const r=c.getBoundingClientRect();py=Math.max(0,Math.min(330,(e.clientY-r.top)*420/r.height-45))});
document.querySelector('#start').onclick=()=>{me=0;ai=0;reset()};difficulty.addEventListener('change',reset);frame();
