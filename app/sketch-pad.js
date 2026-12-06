/* Pen strokes stay editable, in image-relative coordinates; preview and print use the same smoothed paths. */
function bindSketchPad(stage,d,point,ink,redraw,dirty){
 const bar=document.createElement('div');bar.className='sketch-toolbar';bar.innerHTML=`<label class="field">Drawing tool<select data-sketch-mode>${opt([['annotate','Labels & arrows'],['pen','Freehand / handwriting'],['eraser','Erase a stroke']],'annotate')}</select></label><div class="btn-row"><button type="button" class="btn" data-sketch-undo disabled>Undo</button><button type="button" class="btn" data-sketch-redo disabled>Redo</button></div><small data-sketch-hint aria-live="polite">The white paper around the picture is available for labels and handwriting.</small>`;stage.before(bar);
 const mode=$('[data-sketch-mode]',bar),undo=$('[data-sketch-undo]',bar),redo=$('[data-sketch-redo]',bar),hint=$('[data-sketch-hint]',bar),past=[],future=[];let live=null;
 const changed=()=>{undo.disabled=!past.length;redo.disabled=!future.length;dirty();redraw()};
 function remember(before){past.push({before,after:d.strokes.slice()});if(past.length>50)past.shift();future.length=0;changed()}
 undo.onclick=()=>{if(!past.length||live)return;const a=past.pop();d.strokes=a.before.slice();future.push(a);changed();hint.textContent='Last drawing edit undone.'};
 redo.onclick=()=>{if(!future.length||live)return;const a=future.pop();d.strokes=a.after.slice();past.push(a);changed();hint.textContent='Drawing edit restored.'};
 mode.onchange=()=>{redraw();stage.dataset.inkMode=mode.value;hint.textContent=mode.value==='pen'?'Draw on the picture or white margin. Ink colour and line weight are set below.':mode.value==='eraser'?'Tap a pen stroke to erase it. Labels and the original image are not erased.':'Drag a label or its target freely across the picture edge onto the white paper.'};
 const W=800,H=W*d.height/d.width;let frame=0;
 const stop=e=>{e.preventDefault();e.stopImmediatePropagation()};
 function sample(e,final=false){const p=live.map(e),points=live.stroke.points,prev=points[points.length-1],dt=Math.max(1,Math.min(50,e.timeStamp-live.time));live.time=e.timeStamp;const alpha=final||!prev?1:1-Math.exp(-dt/4);const x=prev?prev[0]+alpha*(p.x-prev[0]):p.x,y=prev?prev[1]+alpha*(p.y-prev[1]):p.y;if(!prev||final||Math.hypot((x-prev[0])*W,(y-prev[1])*H)>.55)points.push([+x.toFixed(4),+y.toFixed(4)]);if(points.length>800)live.stroke.points=points.filter((_,i)=>i%2===0||i===points.length-1)}
 function paint(){frame=0;if(live)live.path.setAttribute('d',inkPath(live.stroke.points,W,H))}
 stage.addEventListener('pointerdown',e=>{
  if(mode.value==='annotate'||e.target.closest('[data-grip="figure"],[data-grip="resize"]')||!e.target.closest('svg'))return;
  stop(e);if(e.button!==0||live)return;
  if(mode.value==='eraser'){const hit=e.target.closest('[data-ink-index]');if(!hit){hint.textContent='Tap a coloured pen stroke to erase it.';return}const before=d.strokes.slice();d.strokes.splice(+hit.dataset.inkIndex,1);remember(before);hint.textContent='Stroke erased. Undo restores it.';return}
  if(d.strokes.length>=240){hint.textContent='This figure already has 240 strokes. Erase a stroke before drawing more.';return}
  const stroke={...ink(),points:[]},path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('fill','none');path.setAttribute('stroke',stroke.color);path.setAttribute('stroke-width',stroke.weight);path.setAttribute('stroke-linejoin','round');path.setAttribute('stroke-linecap','round');path.setAttribute('pointer-events','none');$('svg',stage).append(path);live={id:e.pointerId,stroke,path,map:point.capture(),time:e.timeStamp};sample(e);paint();stage.setPointerCapture(e.pointerId);
 },true);
 stage.addEventListener('pointermove',e=>{if(!live||e.pointerId!==live.id)return;stop(e);const batch=e.getCoalescedEvents?e.getCoalescedEvents():[];if(batch.length)for(const item of batch)sample(item);else sample(e);if(!frame)frame=requestAnimationFrame(paint)},true);
 function end(e,cancel){if(!live||e.pointerId!==live.id)return;stop(e);cancelAnimationFrame(frame);frame=0;if(!cancel)sample(e,true);const stroke=live.stroke;live.path.remove();live=null;if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);if(cancel)return;const total=d.strokes.reduce((n,s)=>n+s.points.length,0)+stroke.points.length;if(total>32000){hint.textContent='This drawing is full. Erase unused strokes before adding more ink.';return}const before=d.strokes.slice();d.strokes.push(stroke);remember(before);hint.textContent='Stroke added. Save the paper to keep your drawing.'}
 stage.addEventListener('pointerup',e=>end(e,false),true);stage.addEventListener('pointercancel',e=>end(e,true),true);
}
