// @ts-nocheck — plain JS ported as is from Syntactile.
// Symbol documents for annotation with Sonova (Aural Sonology) glyph outlines. Square editor space 1000×1000;
// font units are 2400/em, so scale 1/6 draws a mass glyph (1200 units) 200 units high. The anchor is the notehead:
// the point from which rhythmic stems would leave in a hypothetical staff notation.
export const SIZE=1000,BASE=1/6,STEM=350;
let cache=null;
export async function loadPalette(){if(!cache)cache=fetch('/media/sonova-palette/palette.json').then(r=>{if(!r.ok)throw Error('palette');return r.json();});return cache;}
export const glyphMap=p=>Object.fromEntries(p.groups.flatMap(g=>g.glyphs.map(x=>[x.cp,x])));
export function parseCodepoints(code=''){return code.split(/\s+/).filter(Boolean).flatMap(t=>{const [cp,n]=t.split('×');return Array(+(n??1)).fill(cp.toUpperCase());});}
export function docFromCodepoints(code,map){
 const cps=parseCodepoints(code).filter(cp=>map[cp]);const adv=cp=>(map[cp].adv||map[cp].box[2])*BASE;
 const total=cps.reduce((a,cp)=>a+adv(cp),0);let x=(SIZE-total)/2;const y=SIZE/2+1200*BASE;
 const items=cps.map(cp=>{const it={cp,x:Math.round(x),y:Math.round(y),s:BASE};x+=adv(cp);return it;});
 const first=items[0];
 return {version:'glyph-doc/v1',size:SIZE,items,anchor:first?{x:Math.round(first.x+600*BASE),y:SIZE/2}:{x:SIZE/2,y:SIZE/2},stem:'up'};
}
export function itemBox(it,map){const [bx,by,bw,bh]=map[it.cp].box;return {x:it.x+bx*it.s,y:it.y+by*it.s,w:bw*it.s,h:bh*it.s};}
export function stemEnd(doc){return doc.stem==='down'?doc.anchor.y+STEM:doc.anchor.y-STEM;}
// Cropped SVG for frames and exports; anchor and stem kept as data attributes and metadata (cropped coordinates).
export function docToSVG(doc,map,{stem=false,pad=40}={}){
 const boxes=doc.items.filter(it=>map[it.cp]).map(it=>itemBox(it,map));
 if(!boxes.length)return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>';
 let x0=Math.min(...boxes.map(b=>b.x),doc.anchor.x),y0=Math.min(...boxes.map(b=>b.y),doc.anchor.y),x1=Math.max(...boxes.map(b=>b.x+b.w),doc.anchor.x),y1=Math.max(...boxes.map(b=>b.y+b.h),doc.anchor.y);
 if(stem&&doc.stem!=='none'){y0=Math.min(y0,stemEnd(doc));y1=Math.max(y1,stemEnd(doc));}
 x0-=pad;y0-=pad;x1+=pad;y1+=pad;const f=n=>+n.toFixed(2);
 const paths=doc.items.filter(it=>map[it.cp]).map(it=>`<path transform="translate(${f(it.x-x0)} ${f(it.y-y0)}) scale(${f(it.s)})" d="${map[it.cp].d}"/>`).join('');
 const ax=f(doc.anchor.x-x0),ay=f(doc.anchor.y-y0);
 const st=stem&&doc.stem!=='none'?`<line x1="${ax}" y1="${ay}" x2="${ax}" y2="${f(stemEnd(doc)-y0)}" stroke="#000" stroke-width="12"/>`:'';
 const meta=JSON.stringify({anchor:{x:ax,y:ay},stem:doc.stem,glyphs:doc.items.map(i=>i.cp),font:'Sonova UC outlines'});
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(x1-x0)} ${f(y1-y0)}" data-anchor-x="${ax}" data-anchor-y="${ay}" data-stem="${doc.stem}"><metadata>${meta}</metadata><g fill="#000">${paths}</g>${st}</svg>`;
}
