// Logo candidates v3 — broad concepts, no V, no dipper. Jason picks first.
import sharp from "sharp";
const NAVY="#12294f",BLUE="#1d5fd1",SKY="#7db3ff",GOLD="#d9a441",CREAM="#f7f1de";
const spark=(x,y,r,f)=>`<path d="M${x} ${y-r} L${x+r*.2} ${y-r*.2} L${x+r} ${y} L${x+r*.2} ${y+r*.2} L${x} ${y+r} L${x-r*.2} ${y+r*.2} L${x-r} ${y} L${x-r*.2} ${y-r*.2}Z" fill="${f}"/>`;
const C=[
["A","星字一笔","「星」字几何化",`<rect x="2" y="2" width="96" height="96" rx="22" fill="${NAVY}"/><path d="M30 28h40M50 28v18M32 58h36M32 58v18h36V58M50 46v30" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/>${spark(78,24,10,GOLD)}`],
["B","蜡烛星焰","生日蜡烛，火焰是一颗星",`<rect x="2" y="2" width="96" height="96" rx="22" fill="${CREAM}"/>${spark(50,26,15,GOLD)}<rect x="40" y="44" width="20" height="38" rx="4" fill="${BLUE}"/><path d="M40 56l20-8M40 70l20-8" stroke="${SKY}" stroke-width="5"/>`],
["C","日期页","年册一页，圈住一个日子",`<rect x="14" y="12" width="72" height="80" rx="10" fill="#fff" stroke="${NAVY}" stroke-width="5"/><path d="M14 34h72" stroke="${BLUE}" stroke-width="10"/><circle cx="50" cy="63" r="16" fill="none" stroke="${GOLD}" stroke-width="6"/>${spark(50,63,8,BLUE)}`],
["D","行星","一颗行星与星环",`<rect x="2" y="2" width="96" height="96" rx="22" fill="${NAVY}"/><circle cx="50" cy="50" r="22" fill="${BLUE}"/><ellipse cx="50" cy="54" rx="40" ry="13" fill="none" stroke="${GOLD}" stroke-width="6" transform="rotate(-18 50 54)"/>${spark(76,24,9,"#fff")}`],
["E","蓝海","应援蓝海浪托起一星",`<rect x="2" y="2" width="96" height="96" rx="22" fill="${BLUE}"/><clipPath id="e"><rect x="2" y="2" width="96" height="96" rx="22"/></clipPath><g clip-path="url(#e)"><path d="M0 68q14-14 28 0t28 0 28 0 16 0v32H0Z" fill="${NAVY}"/></g><path d="M8 58q14-14 28 0t28 0 28 0" fill="none" stroke="${SKY}" stroke-width="6"/>${spark(50,34,17,"#fff")}`],
["F","双星","大小两颗星，彼此记得",`<rect x="2" y="2" width="96" height="96" rx="22" fill="${NAVY}"/>${spark(38,44,24,"#fff")}${spark(70,66,14,GOLD)}<circle cx="76" cy="28" r="3" fill="${SKY}"/><circle cx="22" cy="76" r="3" fill="${SKY}"/>`],
["G","蛋糕星","极简蛋糕，星作樱桃",`<rect x="2" y="2" width="96" height="96" rx="22" fill="${CREAM}"/><path d="M24 58h52v24H24Z" fill="${BLUE}"/><path d="M24 58q9 10 17 0t17 0 18 0" fill="none" stroke="#fff" stroke-width="6"/>${spark(50,36,14,GOLD)}<path d="M50 50v8" stroke="${NAVY}" stroke-width="4"/>`],
["H","星历圆","圆历刻度，今天被点亮",`<circle cx="50" cy="50" r="42" fill="${NAVY}"/>${Array.from({length:12},(_,i)=>{const a=i*Math.PI/6;return `<circle cx="${50+32*Math.sin(a)}" cy="${50-32*Math.cos(a)}" r="3" fill="${SKY}"/>`}).join("")}${spark(50,50,16,GOLD)}`],
];
let rows="";
C.forEach(([id,name,idea,svg],i)=>{const y=150+i*150;
 rows+=`<text x="48" y="${y+8}" font-size="30" font-weight="bold" fill="#1c2433">${id} ${name}</text><text x="48" y="${y+44}" font-size="24" fill="#5a6474">${idea}</text>`;
 [[330,120],[500,96],[620,48],[700,32],[760,16]].forEach(([x,s])=>{rows+=`<g transform="translate(${x},${y-40}) scale(${s/100})">${svg}</g>`});
 rows+=`<rect x="830" y="${y-40}" width="120" height="120" fill="#1c2433"/><g transform="translate(866,${y-4}) scale(.48)">${svg}</g>`;});
const sheet=`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${150+C.length*150}"><rect width="100%" height="100%" fill="#f4f6fa"/><text x="48" y="70" font-size="40" font-weight="bold" fill="#1c2433">Logo 候选 v3（无 V、无北斗）</text><text x="48" y="112" font-size="25" fill="#5a6474">每行：大图 / 96 / 48 / 32 / 16 实际像素 / 深底 48</text>${rows}</svg>`;
await sharp(Buffer.from(sheet)).png().toFile("docs/assets/mocks/logo-candidates-v3.png");
// dipper verify
import fs from "node:fs";
const d=JSON.parse(fs.readFileSync("src/shared/dipper.json","utf8"));
const RA0=d.stars.reduce((s,x)=>s+x.raHours,0)/7;
const pts=d.stars.map(s=>({n:s.name,x:(s.raHours-RA0)*15*Math.cos(55*Math.PI/180),y:-(s.decDeg-55)}));
const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y),k=760/(Math.max(...xs)-Math.min(...xs));
const P=pts.map(p=>({n:p.n,x:120+(p.x-Math.min(...xs))*k,y:140+(p.y-Math.min(...ys))*k}));
const lines=d.edges.map(([a,b])=>`<line x1="${P[a].x}" y1="${P[a].y}" x2="${P[b].x}" y2="${P[b].y}" stroke="${SKY}" stroke-width="4"/>`).join("");
const stars=P.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="10" fill="${GOLD}"/><text x="${p.x+16}" y="${p.y-12}" font-size="26" fill="#fff">${p.n}</text>`).join("");
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="620"><rect width="100%" height="100%" fill="${NAVY}"/><text x="60" y="70" font-size="34" fill="#fff">北斗是漏勺：顺序连线，无天枢-天权</text>${lines}${stars}</svg>`)).png().toFile("docs/assets/mocks/dipper-lines-verify.png");
console.log("ok");
