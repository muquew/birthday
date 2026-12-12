// Logo candidates v4 — refine B 蜡烛星焰 + E 蓝海, 4 variants each. Jason picks.
import sharp from "sharp";
const NAVY="#12294f",BLUE="#1d5fd1",SKY="#7db3ff",GOLD="#d9a441",CREAM="#f7f1de",WHITE="#fff";
const spark=(x,y,r,f)=>`<path d="M${x} ${y-r} L${x+r*.22} ${y-r*.22} L${x+r} ${y} L${x+r*.22} ${y+r*.22} L${x} ${y+r} L${x-r*.22} ${y+r*.22} L${x-r} ${y} L${x-r*.22} ${y-r*.22}Z" fill="${f}"/>`;
const tile=(bg,inner)=>`<rect x="2" y="2" width="96" height="96" rx="22" fill="${bg}"/>${inner}`;
const C=[
["B1","蜡烛星焰·精修","焰心+斜纹+底托",tile(CREAM,`${spark(50,25,16,GOLD)}${spark(50,25,7,WHITE)}<path d="M50 38v6" stroke="${NAVY}" stroke-width="4" stroke-linecap="round"/><clipPath id="b1"><rect x="39" y="44" width="22" height="36" rx="5"/></clipPath><rect x="39" y="44" width="22" height="36" rx="5" fill="${BLUE}"/><g clip-path="url(#b1)"><path d="M36 58l28-10M36 72l28-10" stroke="${SKY}" stroke-width="6"/></g><rect x="31" y="82" width="38" height="6" rx="3" fill="${NAVY}"/>`)],
["B2","蜡烛星焰·夜空","深蓝底金焰光晕，夜里点亮",tile(NAVY,`<circle cx="50" cy="27" r="21" fill="${GOLD}" opacity=".22"/>${spark(50,27,16,GOLD)}<path d="M50 40v5" stroke="${CREAM}" stroke-width="4" stroke-linecap="round"/><rect x="40" y="45" width="20" height="37" rx="5" fill="${WHITE}"/><path d="M40 58l20-8M40 72l20-8" stroke="${BLUE}" stroke-width="5"/><circle cx="24" cy="24" r="2.5" fill="${SKY}"/><circle cx="78" cy="38" r="2.5" fill="${SKY}"/>`)],
["B3","蜡烛星焰·极简","单色烛身，小尺寸最稳",tile(BLUE,`${spark(50,26,17,GOLD)}<rect x="41" y="46" width="18" height="36" rx="4" fill="${WHITE}"/><rect x="41" y="46" width="18" height="8" rx="4" fill="${SKY}"/>`)],
["B4","蜡烛星焰·三烛","三烛群星",tile(CREAM,`${spark(50,22,14,GOLD)}${spark(29,36,8,BLUE)}${spark(71,36,8,BLUE)}<rect x="43" y="40" width="14" height="42" rx="4" fill="${NAVY}"/><rect x="23" y="50" width="12" height="32" rx="4" fill="${BLUE}"/><rect x="65" y="50" width="12" height="32" rx="4" fill="${BLUE}"/><rect x="18" y="84" width="64" height="5" rx="2.5" fill="${GOLD}"/>`)],
["E1","蓝海·精修","双浪托星",tile(BLUE,`<clipPath id="e1"><rect x="2" y="2" width="96" height="96" rx="22"/></clipPath><g clip-path="url(#e1)"><path d="M0 70q13-13 26 0t26 0 26 0 22 0v30H0Z" fill="${NAVY}"/></g><path d="M6 59q13-13 26 0t26 0 26 0" fill="none" stroke="${SKY}" stroke-width="6" stroke-linecap="round"/>${spark(50,33,18,WHITE)}`)],
["E2","蓝海·深海金星","三层浪+金星，应援蓝海",tile(NAVY,`<clipPath id="e2"><rect x="2" y="2" width="96" height="96" rx="22"/></clipPath><g clip-path="url(#e2)"><path d="M0 62q13-12 26 0t26 0 26 0 22 0v38H0Z" fill="${BLUE}"/><path d="M0 76q13-12 26 0t26 0 26 0 22 0v24H0Z" fill="${SKY}" opacity=".75"/></g>${spark(50,32,17,GOLD)}<circle cx="24" cy="22" r="2.5" fill="${SKY}"/><circle cx="78" cy="26" r="2.5" fill="${SKY}"/>`)],
["E3","蓝海·一线浪","极简一浪一星，16px 清晰",tile(WHITE,`${spark(50,36,19,BLUE)}<path d="M8 74q14-16 28 0t28 0 28 0" fill="none" stroke="${BLUE}" stroke-width="9" stroke-linecap="round"/><path d="M22 88q14-12 28 0t28 0" fill="none" stroke="${SKY}" stroke-width="6" stroke-linecap="round"/>`)],
["E4","蓝海·圆徽","圆形徽章，浪托金星",`<circle cx="50" cy="50" r="47" fill="${BLUE}"/><clipPath id="e4"><circle cx="50" cy="50" r="47"/></clipPath><g clip-path="url(#e4)"><path d="M0 68q13-13 26 0t26 0 26 0 22 0v32H0Z" fill="${NAVY}"/></g><path d="M8 58q13-13 26 0t26 0 26 0" fill="none" stroke="${WHITE}" stroke-width="5" stroke-linecap="round"/>${spark(50,34,16,GOLD)}`],
];
let rows="";
C.forEach(([id,name,idea,svg],i)=>{const y=150+i*150;
 rows+=`<text x="48" y="${y+8}" font-size="30" font-weight="bold" fill="#1c2433">${id} ${name}</text><text x="48" y="${y+44}" font-size="23" fill="#5a6474">${idea}</text>`;
 [[330,120],[500,96],[620,48],[700,32],[760,16]].forEach(([x,s])=>{rows+=`<g transform="translate(${x},${y-40}) scale(${s/100})">${svg}</g>`});
 rows+=`<rect x="830" y="${y-40}" width="120" height="120" fill="#1c2433"/><g transform="translate(866,${y-4}) scale(.48)">${svg}</g>`;});
const sheet=`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${150+C.length*150}"><rect width="100%" height="100%" fill="#f4f6fa"/><text x="48" y="70" font-size="40" font-weight="bold" fill="#1c2433">Logo 优化 B 蜡烛星焰 / E 蓝海</text><text x="48" y="112" font-size="25" fill="#5a6474">每行：大图 / 96 / 48 / 32 / 16 实际像素 / 深底 48</text>${rows}</svg>`;
await sharp(Buffer.from(sheet)).png().toFile("docs/assets/mocks/logo-candidates-be.png");
console.log("ok");
