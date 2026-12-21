<script>
 // @ts-nocheck — plain-JS component ported as is from Syntactile.
 // Ported from Syntactile (src/lib/components/materials/GlyphEditor.svelte), 2026-12-21.
 // Square symbol editor (in the spirit of Sibelius' symbol editor): place Sonova glyphs to annotate a sound,
 // move/scale them, and set the notehead (anchor) from which rhythmic stems would leave. Annotation only:
 // the glyph outlines themselves are not editable.
 import {onMount} from 'svelte';
  import {SIZE,BASE,loadPalette,glyphMap,docFromCodepoints,itemBox,stemEnd,docToSVG} from './glyph.js';
 const words=(lang,es,en,fr,nb)=>({es,en,fr,nb}[lang]??en);
 let {codepoints='',initial=null,lang='es',onsave=()=>{},oncancel=()=>{}}=$props();
 const t=(...x)=>words(lang,...x);
 let palette=$state(null),map=$state({}),doc=$state(null),sel=$state(-1),tool=$state('move'),group=$state('mass'),error=$state('');
 let svg=$state(),history=[],drag=null;
 onMount(async()=>{try{palette=await loadPalette();map=glyphMap(palette);doc=initial?structuredClone(initial):docFromCodepoints(codepoints,map);}catch{error=t('No se pudo cargar la paleta.','Palette unavailable.','Palette indisponible.','Paletten er utilgjengelig.');}});
 const snap=v=>Math.round(v/10)*10;
 function commit(){history.push(JSON.stringify($state.snapshot(doc)));if(history.length>80)history.shift();}
 function undo(){const h=history.pop();if(h)doc=JSON.parse(h);sel=-1;}
 function point(e){const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(svg.getScreenCTM().inverse());return {x:q.x,y:q.y};}
 function add(cp){commit();const last=doc.items.at(-1);const g=map[cp];
  const x=last?last.x+(map[last.cp].adv||map[last.cp].box[2])*last.s:SIZE/2-600*BASE;doc.items.push({cp,x:snap(x),y:last?last.y:snap(SIZE/2+1200*BASE),s:last?.s??BASE});sel=doc.items.length-1;}
 function down(e,i){e.stopPropagation();svg.focus();const p=point(e);
  if(tool==='anchor'){commit();doc.anchor={x:snap(p.x),y:snap(p.y)};return;}
  if(i<0){sel=-1;return;}commit();sel=i;const it=doc.items[i];drag={dx:p.x-it.x,dy:p.y-it.y,id:e.pointerId};svg.setPointerCapture(e.pointerId);}
 function move(e){if(!drag)return;const p=point(e);const it=doc.items[sel];it.x=snap(p.x-drag.dx);it.y=snap(p.y-drag.dy);}
 function up(){drag=null;}
 function scale(f){if(sel<0)return;commit();const it=doc.items[sel];it.s=Math.min(BASE*4,Math.max(BASE*0.25,+(it.s*f).toFixed(4)));}
 function remove(){if(sel<0)return;commit();doc.items.splice(sel,1);sel=-1;}
 function key(e){
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo();return;}
  const step=e.shiftKey?50:10,d={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
  if(d){e.preventDefault();commit();if(tool==='anchor'||sel<0){doc.anchor.x+=d[0];doc.anchor.y+=d[1];}else{doc.items[sel].x+=d[0];doc.items[sel].y+=d[1];}return;}
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove();}
  if(e.key==='+'||e.key==='=')scale(1.1);if(e.key==='-')scale(1/1.1);
  if(e.key==='n')tool=tool==='anchor'?'move':'anchor';
 }
 function reset(){commit();doc=docFromCodepoints(codepoints,map);sel=-1;}
 function save(){const d=$state.snapshot(doc);onsave({doc:d,svg:docToSVG(d,map),svgWithStem:docToSVG(d,map,{stem:true}),anchor:d.anchor});}
 const name=g=>g.name[lang==='es'?0:1];
 let box=$derived(doc&&sel>=0&&doc.items[sel]&&map[doc.items[sel].cp]?itemBox(doc.items[sel],map):null);
</script>
<div class="glyph-editor">
 {#if error}<p class="error" role="alert">{error}</p>{/if}
 {#if doc}
 <div class="tools" role="toolbar" aria-label={t('Herramientas','Tools','Outils','Verktøy')}>
  <button class:chosen={tool==='move'} aria-pressed={tool==='move'} onclick={()=>tool='move'}>{t('mover','move','déplacer','flytt')}</button>
  <button class:chosen={tool==='anchor'} aria-pressed={tool==='anchor'} onclick={()=>tool='anchor'} title="N">{t('cabeza de nota','notehead','tête de note','notehode')}</button>
  <span class="sep"></span>
  <span class="label">{t('plica','stem','hampe','hals')}</span>{#each [['up','↑'],['down','↓'],['none','—']] as [v,l]}<button class:chosen={doc.stem===v} aria-pressed={doc.stem===v} onclick={()=>{commit();doc.stem=v;}} aria-label={`${t('plica','stem','hampe','hals')} ${v}`}>{l}</button>{/each}
  <span class="sep"></span>
  <button onclick={()=>scale(1/1.1)} disabled={sel<0} aria-label={t('achicar','smaller','réduire','mindre')}>−</button><button onclick={()=>scale(1.1)} disabled={sel<0} aria-label={t('agrandar','larger','agrandir','større')}>+</button>
  <button onclick={remove} disabled={sel<0}>{t('quitar','remove','retirer','fjern')}</button><button onclick={undo}>{t('deshacer','undo','annuler','angre')}</button>
  <button onclick={reset}>{t('desde descriptores','from descriptors','depuis les descripteurs','fra deskriptorer')}</button>
 </div>
 <div class="work">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (keyboard equivalents: arrows, +/−, Delete, N) -->
  <svg bind:this={svg} class="canvas" class:anchor-tool={tool==='anchor'} viewBox="0 0 {SIZE} {SIZE}" tabindex="0" role="application" aria-label={t('Lienzo del símbolo','Symbol canvas','Canevas du symbole','Symbollerret')} onkeydown={key} onpointerdown={e=>down(e,-1)} onpointermove={move} onpointerup={up} onpointercancel={up}>
   {#each Array(19) as _,i}<line class="grid" class:major={(i+1)%4===0} x1={(i+1)*50} y1="0" x2={(i+1)*50} y2={SIZE}/><line class="grid" class:major={(i+1)%4===0} x1="0" y1={(i+1)*50} x2={SIZE} y2={(i+1)*50}/>{/each}
   <line class="center" x1={SIZE/2} y1="0" x2={SIZE/2} y2={SIZE}/><line class="center" x1="0" y1={SIZE/2} x2={SIZE} y2={SIZE/2}/>
   {#each doc.items as it,i}{#if map[it.cp]}<!-- svelte-ignore a11y_no_static_element_interactions --><path class="glyph" class:selected={i===sel} transform="translate({it.x} {it.y}) scale({it.s})" d={map[it.cp].d} onpointerdown={e=>down(e,i)}/>{/if}{/each}
   {#if box}<rect class="sel" x={box.x-8} y={box.y-8} width={box.w+16} height={box.h+16}/>{/if}
   {#if doc.stem!=='none'}<line class="stem" x1={doc.anchor.x} y1={doc.anchor.y} x2={doc.anchor.x} y2={stemEnd(doc)}/>{/if}
   <g class="anchor" transform="translate({doc.anchor.x} {doc.anchor.y})"><circle r="16"/><line x1="-26" x2="26"/><line y1="-26" y2="26"/></g>
  </svg>
  <div class="palette">
   <div class="groups">{#each palette.groups as g}<button class:chosen={group===g.key} onclick={()=>group=g.key}>{name(g)}</button>{/each}</div>
   <div class="glyphs">{#each palette.groups.find(g=>g.key===group).glyphs as g}<button onclick={()=>add(g.cp)} title={`${g.cp} · ${name(g)}`}><svg viewBox="{g.box[0]-80} {g.box[1]-80} {g.box[2]+160} {g.box[3]+160}" aria-hidden="true"><path d={g.d}/></svg><span>{name(g)}</span></button>{/each}</div>
  </div>
 </div>
 <p class="note">{t('Arrastrá para mover; flechas: 10 (Shift: 50); + − escala; N: cabeza de nota. La cruz roja es el punto del que saldrían las plicas.','Drag to move; arrows: 10 (Shift: 50); + − scale; N: notehead. The red cross is where stems would leave.','Glisser pour déplacer ; flèches : 10 (Maj : 50) ; + − échelle ; N : tête de note. La croix rouge marque le départ des hampes.','Dra for å flytte; piltaster: 10 (Shift: 50); + − skala; N: notehode. Det røde krysset er der halsene starter.')} {t('Contornos de Sonova UC (Hedman), selección para anotación; la fuente no se distribuye.','Sonova UC outlines (Hedman), a selection for annotation; the font is not distributed.','Contours Sonova UC (Hedman), sélection pour l’annotation ; la police n’est pas distribuée.','Sonova UC-konturer (Hedman), utvalg for annotasjon; fonten distribueres ikke.')}</p>
 <div class="actions"><button class="button" onclick={save}>{t('Guardar símbolo','Save symbol','Enregistrer le symbole','Lagre symbol')}</button><button class="text-link" onclick={oncancel}>{t('Cancelar','Cancel','Annuler','Avbryt')}</button></div>
 {:else if !error}<p class="note">…</p>{/if}
</div>
<style>
 .glyph-editor{--line:var(--border,#ccc);--ink:var(--text,#111);--muted:var(--text-dim,#777);--mono:ui-monospace,Menlo,monospace;display:grid;gap:14px}
 .tools{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.tools button,.groups button{border:1px solid var(--line);min-height:40px;min-width:40px;padding:0 12px;font:12px var(--mono)}.tools button.chosen,.groups button.chosen{background:var(--ink);color:var(--bg)}.tools button:disabled{opacity:.35}
 .sep{width:1px;height:28px;background:var(--line);margin:0 4px}.label{font:11px var(--mono);color:var(--muted)}
 .work{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,.8fr);gap:16px;align-items:start}
 .canvas{display:block;width:100%;aspect-ratio:1;background:#fafaf7;border:1px solid var(--line);touch-action:none;cursor:default}.canvas:focus-visible{outline:2px solid var(--accent)}.canvas.anchor-tool{cursor:crosshair}
 .grid{stroke:#000;stroke-opacity:.06;stroke-width:1}.grid.major{stroke-opacity:.14}.center{stroke:#000;stroke-opacity:.25;stroke-dasharray:6 6}
 .glyph{fill:#111;cursor:move}.glyph.selected{fill:var(--accent,#e8452c)}.sel{fill:none;stroke:var(--accent,#e8452c);stroke-dasharray:8 6;stroke-width:2}
 .stem{stroke:#111;stroke-width:12;stroke-opacity:.55}.anchor circle{fill:none;stroke:#e8452c;stroke-width:4}.anchor line{stroke:#e8452c;stroke-width:4}
 .groups{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px}.glyphs{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:6px}
 .glyphs button{display:grid;gap:4px;justify-items:center;border:1px solid var(--line);padding:8px 4px;min-height:44px}.glyphs svg{width:100%;height:42px}.glyphs path{fill:currentColor}.glyphs span{font:9px/1.2 var(--mono);color:var(--muted);text-align:center}
 .actions{display:flex;gap:16px;align-items:center}
 @media(max-width:760px){.work{grid-template-columns:1fr}}
</style>
