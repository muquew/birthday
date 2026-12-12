// Logo B2 夜空 refine — 4 variants. Jason picks, not applied.
import sharp from "sharp";
const NAVY="#10264a",DEEP="#0a1a36",BLUE="#1d5fd1",SKY="#7db3ff",GOLD="#e0aa3e",CREAM="#f7f1de",WHITE="#fff";
const spark=(x,y,r,f)=>`<path d="M${x} ${y-r} L${x+r*.2} ${y-r*.2} L${x+r} ${y} L${x+r*.2} ${y+r*.2} L${x} ${y+r} L${x-r*.2} ${y+r*.2} L${x-r} ${y} L${x-r*.2} ${y-r*.2}Z" fill="${f}"/>`;
const tile=(bg,inner)=>`<rect x="2" y="2" width="96" height="96" rx="22" fill="${bg}"/>${inner}`;
const stripes=(id,x,y,w,h,c)=>`<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/></clipPath><g clip-path="url(#${id})"><path d="M${x-4} ${y+16}l${w+8} -9M${x-4} ${y+30}l${w+8} -9" stroke="${c}" stroke-width="6"/></g>`;
const C=[
["B2a","大焰","焰放大、无光晕圈",tile(NAVY,`${spark(50,26,20,GOLD)}${spark(50,26,8,CREAM)}<path d="M50 43v5" stroke="${CREAM}" stroke-width="4" stroke-linecap="round"/><rect x="38" y="48" width="24" height="36" rx="6" fill="${WHITE}"/>${stripes("a",38,48,24,36,BLUE)}<circle cx="22" cy="22" r="2.5" fill="${SKY}"/><circle cx="80" cy="34" r="2.5" fill="${SKY}"/>`)],
["B2b","柔光","径向光晕、奶油烛",`<defs><radialGradient id="g" cx="50%" cy="30%" r="55%"><stop offset="0%" stop-color="#2a4d8f"/><stop offset="100%" stop-color="${DEEP}"/></radialGradient></defs>${tile("url(#g)",`${spark(50,27,17,GOLD)}<path d="M50 41v5" stroke="${CREAM}" stroke-width="4" stroke-linecap="round"/><rect x="39" y="46" width="22" height="38" rx="6" fill="${CREAM}"/><rect x="39" y="62" width="22" height="7" fill="${GOLD}"/>`)}`],
["B2c","极简夜","去斜纹星点，粗剪影",tile(DEEP,`${spark(50,27,19,GOLD)}<rect x="39" y="47" width="22" height="37" rx="6" fill="${WHITE}"/><rect x="39" y="47" width="22" height="9" rx="4" fill="${SKY}"/>`)],
["B2d","星尘蜡滴","渐变夜空+星尘蜡滴",`<defs><linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1a3a6e"/><stop offset="100%" stop-color="${DEEP}"/></linearGradient></defs>${tile("url(#d)",`${spark(50,25,17,GOLD)}${spark(23,30,6,SKY)}${spark(79,20,5,SKY)}${spark(74,48,4,SKY)}<path d="M50 39v5" stroke="${CREAM}" stroke-width="4" stroke-linecap="round"/><path d="M39 50q0-6 6-6h10q6 0 6 6v28q0 6-6 6H45q-6 0-6-6Z" fill="${WHITE}"/><path d="M39 52q5 7 10 0q5 7 12 0v-2q0-6-6-6H45q-6 0-6 6Z" fill="${SKY}"/>`)}`],
];
let rows="";
C.forEach(([id,name,idea,svg],i)=>{const y=150+i*150;
 rows+=`<text x="48" y="${y+8}" font-size="30" font-weight="bold" fill="#1c2433">${id} ${name}</text><text x="48" y="${y+44}" font-size="23" fill="#5a6474">${idea}</text>`;
 [[330,120],[500,96],[620,48],[700,32],[760,16]].forEach(([x,s])=>{rows+=`<g transform="translate(${x},${y-40}) scale(${s/100})">${svg}</g>`});
 rows+=`<rect x="830" y="${y-40}" width="120" height="120" fill="#1c2433"/><g transform="translate(866,${y-4}) scale(.48)">${svg}</g>`;});
const sheet=`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${150+C.length*150}"><rect width="100%" height="100%" fill="#f4f6fa"/><text x="48" y="70" font-size="40" font-weight="bold" fill="#1c2433">Logo B2 蜡烛星焰·夜空 精修</text><text x="48" y="112" font-size="25" fill="#5a6474">每行：大图 / 96 / 48 / 32 / 16 实际像素 / 深底 48</text>${rows}</svg>`;
await sharp(Buffer.from(sheet)).png().toFile("docs/assets/mocks/logo-candidates-b2.png");
console.log("ok");
