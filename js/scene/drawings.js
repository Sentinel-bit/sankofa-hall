// Procedural artwork drawn on canvas. Add a new entry to `art` to offer another built-in drawing.
export const rnd=s=>()=>(s=(s*16807)%2147483647)/2147483647;
export function createDrawings(theme){
const R=(x,c,a,b,w,h)=>{x.fillStyle=c;x.fillRect(a,b,w,h)};
const C=(x,c,a,b,r)=>{x.fillStyle=c;x.beginPath();x.arc(a,b,r,0,7);x.fill()};
const poly=(x,c,pts)=>{x.fillStyle=c;x.beginPath();pts.forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));x.closePath();x.fill()};
const star=(x,c,a,b,r)=>poly(x,c,[...Array(10)].map((_,i)=>{const q=i*Math.PI/5-Math.PI/2,k=i%2?r*.382:r;return[a+Math.cos(q)*k,b+Math.sin(q)*k]}));
function sky(x,w,h,top,low){const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,theme.dark?'#000':top);g.addColorStop(1,low);R(x,g,0,0,w,h)}
function kente(x,w,h,seed,strip=64){const r=rnd(seed),cols=[theme.P.gold,theme.P.red,theme.P.green,theme.P.blue,'#e8641c'];
 for(let i=0;i*strip<w;i++)for(let j=0;j*strip<h;j++){const a=i*strip,b=j*strip,m=cols[r()*5|0],n=cols[r()*5|0];R(x,'#000',a,b,strip,strip);
  if((i+j)%2){for(let k=4;k<strip-4;k+=10)R(x,k%20<10?m:n,a+k,b+3,6,strip-6)}
  else{for(let k=4;k<strip-4;k+=12)R(x,m,a+3,b+k,strip-6,5);const s=strip/8;for(let k=0;k<4;k++)R(x,n,a+s*(k+.5),b+s*(3.5-k),s*(7-2*k),s*(2*k+1)*.45)}
  R(x,theme.P.gold,a,b,2,strip)}}
function spiral(x,cx,cy,r,start,dir){x.beginPath();for(let i=0;i<=90;i++){const t=i/90,q=start+dir*t*Math.PI*2.6,k=r*(1-t*.8);x[i?'lineTo':'moveTo'](cx+Math.cos(q)*k,cy+Math.sin(q)*k)}x.stroke()}
function canoe(x,a,b,s,c1,c2){x.fillStyle=c1;x.beginPath();x.moveTo(a-s,b-s*.16);x.quadraticCurveTo(a,b+s*.12,a+s,b-s*.2);x.quadraticCurveTo(a,b+s*.55,a-s,b-s*.16);x.fill();
 x.strokeStyle=c2;x.lineWidth=s*.05;x.beginPath();x.moveTo(a-s*.7,b+s*.04);x.quadraticCurveTo(a,b+s*.26,a+s*.7,b+s*.02);x.stroke();
 R(x,theme.P.gold,a,b-s*.8,s*.025,s*.82);poly(x,theme.P.red,[[a,b-s*.8],[a+s*.34,b-s*.68],[a,b-s*.56]])}

const art={
 kente(x,w,h){kente(x,w,h,11)},
 adinkrahene(x,w,h){R(x,theme.P.ground,0,0,w,h);x.strokeStyle=theme.P.ink;[[250,34],[165,34],[78,34]].forEach(([r,l])=>{x.lineWidth=l;x.beginPath();x.arc(w/2,h/2,r,0,7);x.stroke()});C(x,theme.P.red,w/2,h/2,22)},
 sankofa(x,w,h){R(x,theme.P.ground,0,0,w,h);x.strokeStyle=theme.P.ink;x.lineWidth=30;x.lineCap='round';const m=w/2;
  [-1,1].forEach(s=>{x.beginPath();x.moveTo(m,600);x.bezierCurveTo(m+s*330,420,m+s*330,90,m+s*130,130);x.bezierCurveTo(m+s*30,150,m,230,m,300);x.stroke();
  spiral(x,m+s*105,265,75,s>0?-1.6:-1.54,s);spiral(x,m+s*80,640,60,s>0?3.8:-.66,-s)})},
 dwennimmen(x,w,h){R(x,theme.P.ground,0,0,w,h);x.strokeStyle=theme.P.ink;x.lineWidth=32;x.lineCap='round';
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([i,j])=>{const a=w/2+i*145,b=h/2+j*170;spiral(x,a,b,115,Math.atan2(-j,-i),i*j);x.beginPath();x.moveTo(w/2+i*18,h/2);x.quadraticCurveTo(w/2+i*30,h/2+j*95,a-i*95,b-j*65);x.stroke()});R(x,theme.P.green,w/2-14,h/2-90,28,180)},
 market(x,w,h){R(x,theme.P.ground,0,0,w,h);const r=rnd(7),cs=[theme.P.red,theme.P.gold,theme.P.green,theme.P.blue,'#e8641c','#8b3f9e'];
  for(let j=0;j<7;j++)for(let i=-1;i<7;i++){const a=i*128+(j%2)*64+r()*35,b=80+j*105+r()*25,s=62+j*4,c=cs[r()*6|0];C(x,c,a,b,s);
   for(let k=0;k<8;k+=2){x.fillStyle='rgba(0,0,0,.28)';x.beginPath();x.moveTo(a,b);x.arc(a,b,s,k*.785,(k+1)*.785);x.fill()}C(x,theme.P.gold,a,b,7);
   for(let k=0;k<9;k++)C(x,cs[r()*6|0],a+r()*120-60,b+s+r()*20-8,7)}},
 canoes(x,w,h){sky(x,w,h,'#2b3d73','#d2561f');C(x,theme.P.gold,w*.7,h*.46,70);R(x,theme.dark?'#000':'#123a55',0,h*.52,w,h);const r=rnd(5);
  for(let i=0;i<150;i++){const b=h*.53+r()*h*.46;R(x,r()<.4?theme.P.gold:theme.P.blue,r()*w,b,20+r()*60,2)}
  poly(x,'#3a2415',[[0,h*.52],[0,h*.36],[80,h*.34],[80,h*.38],[200,h*.38],[200,h*.43],[260,h*.52]]);
  canoe(x,260,h*.66,150,'#17633f',theme.P.gold);canoe(x,620,h*.78,190,'#8f241b','#fff1c8');canoe(x,480,h*.58,80,'#1b4c80',theme.P.red)},
 larabanga(x,w,h){sky(x,w,h,'#3f78b5','#e7a04a');R(x,theme.dark?'#120903':'#a9592c',0,h*.78,w,h);const wl='#e9e2d0',base=h*.8;
  const cone=(a,wd,t)=>{poly(x,wl,[[a-wd,base],[a-wd*.28,t],[a+wd*.28,t],[a+wd,base]]);x.strokeStyle='#5a3418';x.lineWidth=7;for(let y=t+50;y<base-60;y+=48){const k=wd*(.28+.72*(y-t)/(base-t));x.beginPath();x.moveTo(a-k-28,y);x.lineTo(a+k+28,y);x.stroke()}};
  R(x,wl,180,h*.58,440,h*.22);cone(210,70,h*.3);cone(400,105,h*.14);[500,570,640].forEach((a,i)=>cone(a,44,h*(.38+i*.03)));
  R(x,'#14100c',150,h*.74,500,h*.06);[260,330,470,540].forEach(a=>R(x,'#14100c',a,h*.65,24,50))},
 nzulezu(x,w,h){sky(x,w,h,'#24506b','#7fae8c');const r=rnd(9);for(let i=0;i<70;i++)C(x,r()<.5?'#0b3d27':'#14573a',r()*w,h*.42+r()*40,28+r()*40);
  R(x,theme.dark?'#000':'#16333a',0,h*.52,w,h);for(let i=0;i<4;i++){const a=60+i*185,b=h*.45+(i%2)*35;
   for(let k=0;k<5;k++){R(x,'#6e4a28',a+k*32,b+80,8,100);R(x,'rgba(150,110,60,.35)',a+k*32,b+190,8,70)}
   R(x,'#a87a45',a,b,140,85);poly(x,'#5d4a2c',[[a-22,b],[a+70,b-70],[a+162,b]]);R(x,theme.P.gold,a+55,b+30,28,55)}
  R(x,'#8c653c',0,h*.74,w,16);canoe(x,420,h*.87,110,'#5a3418',theme.P.gold)},
 kakum(x,w,h){sky(x,w,h,'#6da7b8','#2f6e45');const r=rnd(3);for(let i=0;i<420;i++){const b=h*.2+r()*h*.8;C(x,['#07301d','#0e4a2c','#1a6b3c','#2f8a46'][r()*4|0],r()*w,b,12+r()*38)}
  x.strokeStyle='#d9b779';x.lineWidth=5;const f=(t,s,y)=>[w/2+s*(30+t*t*290),h*.34+t*h*.66-y*(.2+t)];
  [-1,1].forEach(s=>{[0,110].forEach(y=>{x.beginPath();for(let i=0;i<=20;i++)x.lineTo(...f(i/20,s,y));x.stroke()});for(let i=0;i<=16;i++){x.beginPath();x.moveTo(...f(i/16,s,0));x.lineTo(...f(i/16,s,110));x.stroke()}});
  for(let i=0;i<22;i++){const t=i/22;poly(x,'#8a5a2e',[f(t,-1,0),f(t,1,0),f(t+.03,1,0),f(t+.03,-1,0)])}},
 blackstar(x,w,h){R(x,theme.P.red,0,0,w,h/3);R(x,theme.P.gold,0,h/3,w,h/3);R(x,theme.P.green,0,2*h/3,w,h/3);star(x,'#000',w/2,h/2,h*.17)}
};

return{art,kente,R,C,poly,star,spiral,canoe}}
