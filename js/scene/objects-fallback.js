// Simple code-built artefacts, used when a GLB model is missing.
export function createObjects({T,mesh,box,cyl,L,torus,tex,theme,R,poly}){
const obj={
 stool(g){const w=L(0x9a5a24);mesh(box(.8,.08,.4),w,0,.04,0,g);mesh(cyl(.1,.1,.34),w,0,.25,0,g);[-1,1].forEach(a=>[-1,1].forEach(b=>mesh(cyl(.035,.045,.34,10),w,a*.3,.25,b*.13,g)));
  for(let i=-5;i<=5;i++){const s=mesh(box(.095,.07,.42),w,i*.087,.45+i*i*.0065,0,g);s.rotation.z=i*.12}torus(.11,.015,0xe5a91f,g,.25)},
 drum(g){[[-.24,.2,0xa5602a],[.24,.18,0x844a20]].forEach(([x,r,c])=>{const d=new T.Group();d.position.x=x;d.rotation.z=x*.35;g.add(d);
  mesh(new T.LatheGeometry([[.07,0],[.1,.12],[r*.9,.26],[r*1.08,.45],[r,.64]].map(p=>new T.Vector2(...p)),28),new T.MeshLambertMaterial({color:c,side:T.DoubleSide}),0,.02,0,d);
  mesh(cyl(r,r,.02),L(0xe8d6ac),0,.66,0,d);torus(r*1.02,.018,0x2a160a,d,.63);for(let i=0;i<8;i++){const a=i*.785;mesh(cyl(.018,.018,.14,6),L(0xe5c07a),Math.cos(a)*r*1.14,.52,Math.sin(a)*r*1.14,d)}})},
 akuaba(g){const w=L(0x80522f);mesh(cyl(.19,.22,.07),w,0,.035,0,g);mesh(cyl(.065,.085,.36),w,0,.25,0,g);const a=mesh(cyl(.04,.04,.42,10),w,0,.34,0,g);a.rotation.z=Math.PI/2;
  for(let i=0;i<4;i++)torus(.055,.022,0x4a2e1b,g,.45+i*.045);const h=mesh(cyl(.25,.25,.07,40),w,0,.86,0,g);h.rotation.x=Math.PI/2;
  [-.07,.07].forEach(x=>{const b=mesh(new T.TorusGeometry(.055,.01,6,20,Math.PI),L(0xc9953c),x,.87,.045,g)});mesh(box(.025,.13,.03),w,0,.83,.045,g);
  [.2,.27].forEach((y,i)=>torus(.085,.012,i?0xb92d20:0xe5a91f,g,y))},
 beads(g){[[0xe5a91f,0x1c5f9e,.34],[0xb92d20,0xf1e4c4,.25],[0x128a56,0xe8641c,.16]].forEach(([a,b,r],j)=>{const n=Math.round(r*85);for(let i=0;i<n;i++){const q=i/n*6.283;mesh(new T.SphereGeometry(.035,12,8),L(i%4<2?a:b),Math.cos(q)*r,.09+j*.13+Math.sin(q*2)*.025,Math.sin(q)*r,g)}})},
 basket(g){const pts=[[0,0],[.22,.01],[.34,.14],[.35,.28],[.27,.42],[.3,.48]];const t=tex(256,256,(x,w,h)=>{R(x,'#d2a85c',0,0,w,h);[[50,theme.P.red],[100,'#231a10'],[130,theme.P.green],[185,theme.P.red]].forEach(([y,c])=>{for(let i=0;i<16;i++)poly(x,c,[[i*16,y],[i*16+8,y-18],[i*16+16,y],[i*16+8,y+18]])});for(let y=0;y<h;y+=7)R(x,'rgba(60,35,10,.35)',0,y,w,2);for(let i=0;i<w;i+=11)R(x,'rgba(60,35,10,.25)',i,0,2,h)});
  mesh(new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),40),new T.MeshLambertMaterial({map:t,side:T.DoubleSide}),0,.01,0,g);torus(.3,.025,0x6b3f12,g,.49);mesh(new T.TorusGeometry(.29,.028,8,30,Math.PI),L(0x7a3b17),0,.49,0,g)},
 fish(g){const f=new T.Group();f.position.y=.33;g.add(f);const body=mesh(new T.SphereGeometry(.3,32,20),L(0x2c8fa8),0,0,0,f);body.scale.set(1.45,.65,.55);
  const tl=mesh(new T.ConeGeometry(.21,.28,4),L(0xe5a91f),-.54,0,0,f);tl.rotation.z=-Math.PI/2;tl.scale.z=.25;const fin=mesh(new T.ConeGeometry(.12,.2,4),L(0xb92d20),0,.24,0,f);fin.scale.z=.2;
  [-1,1].forEach(s=>{mesh(new T.SphereGeometry(.045,12,8),L(0xffffff),.28,.05,s*.13,f);mesh(new T.SphereGeometry(.022,8,6),L(0),.3,.05,s*.165,f)});
  const seam=torus(.3,.008,0x08242c,f,0);seam.scale.set(1.455,.553,1);mesh(cyl(.03,.03,.2,8),L(0x6b3f12),0,-.24,0,g).position.y=.1}
};
return obj}
