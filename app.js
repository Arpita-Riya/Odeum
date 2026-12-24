'use strict';
// ---------- built-in sounds, generated live (no recordings) ----------
// chord = drone notes (Hz), pulse = beats per second, notes = melody pool, noise = filtered noise level
const SYNTHS = {
  'Tension drone':   {chord:[55,58.3,82.4], wave:'sawtooth', cut:300},
  'Grief pad':       {chord:[110,130.8,164.8], wave:'triangle', cut:700},
  'Hope at dawn':    {chord:[130.8,164.8,196,246.9], wave:'triangle', cut:1200},
  'Temple ritual':   {chord:[73.4,110], wave:'sawtooth', cut:500, pulse:0.7, drum:true},
  'War drums':       {chord:[55], wave:'sawtooth', cut:200, pulse:2.2, drum:true},
  'Heartbeat':       {chord:[], pulse:1.2, drum:true},
  'Royal court':     {chord:[146.8,220,293.7], wave:'sawtooth', cut:900, pulse:0.5, drum:true},
  'Comic sneaking':  {chord:[], wave:'square', cut:1500, pulse:3, notes:[196,233,262,294,311]},
  'Lone harp':       {chord:[], wave:'triangle', cut:2500, pulse:1.3, notes:[220,261.6,293.7,329.6,392,440]},
  'Mystery bells':   {chord:[98], wave:'sine', cut:4000, pulse:0.6, notes:[523,622,698,831,932]},
  'Wind':            {chord:[], noise:0.5, cut:500},
  'Storm':           {chord:[41.2], wave:'sawtooth', cut:900, noise:0.6, pulse:0.3, drum:true},
  'Night':           {chord:[65.4,98], wave:'sine', cut:600, noise:0.08}
};
let ctx;
// files play through a filter so Intensity can darken (low) or open up (high) the sound
function fileFx(audio){
  ctx = ctx || new AudioContext(); ctx.resume();
  const src = ctx.createMediaElementSource(audio), filter = ctx.createBiquadFilter(), shelf = ctx.createBiquadFilter(), out = ctx.createGain();
  filter.type = 'lowpass'; filter.Q.value = 0.5; shelf.type = 'lowshelf'; shelf.frequency.value = 180;
  src.connect(filter); filter.connect(shelf); shelf.connect(out); out.connect(ctx.destination);
  return {intensity: x => {
    const t = ctx.currentTime;
    filter.frequency.setTargetAtTime(600 * Math.pow(30, x), t, 0.2);   // 600 Hz .. 18 kHz
    shelf.gain.setTargetAtTime(6 * x - 6, t, 0.2);                     // -6 .. 0 dB of bass: 100 is the original sound
    out.gain.setTargetAtTime(0.6 + 0.4 * x, t, 0.2);
  }};
}
function makeSynth(def){
  ctx = ctx || new AudioContext(); ctx.resume();
  const out = ctx.createGain(), filter = ctx.createBiquadFilter(), nodes = [];
  out.gain.value = 0; filter.type = 'lowpass'; filter.connect(out); out.connect(ctx.destination);
  let intensity = 0.5, timer = null;
  const start = n => { n.start(); nodes.push(n); };
  def.chord.forEach(f => [-4,4].forEach(d => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = def.wave; o.frequency.value = f; o.detune.value = d; g.gain.value = 0.3/(def.chord.length+1);
    o.connect(g); g.connect(filter); start(o);
  }));
  if (def.noise){
    const buf = ctx.createBuffer(1, ctx.sampleRate*4, ctx.sampleRate), data = buf.getChannelData(0);
    for (let i=0;i<data.length;i++) data[i] = Math.random()*2-1;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.loop = true; g.gain.value = def.noise;
    s.connect(g); g.connect(filter); start(s);
  }
  function hit(freq, type, len, level, dest){
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (dest === out) o.frequency.exponentialRampToValueAtTime(35, t+len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t+0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t+len);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t+len+0.05);
  }
  function beat(){
    if (def.drum) hit(110, 'sine', 0.5, 0.3 + 0.5*intensity, out);
    if (def.notes) hit(def.notes[Math.floor(Math.random()*def.notes.length)], def.wave, 0.9, 0.2 + 0.2*intensity, filter);
    timer = setTimeout(beat, 1000/(def.pulse*(0.6+0.8*intensity)));
  }
  const setIntensity = x => { intensity = x; filter.frequency.setTargetAtTime((def.cut||400)*(0.4+1.2*x), ctx.currentTime, 0.2); };
  setIntensity(0.5);
  if (def.pulse) beat();
  return {
    level: v => out.gain.setTargetAtTime(v, ctx.currentTime, 0.03),
    intensity: setIntensity,
    stop: () => { clearTimeout(timer); nodes.forEach(n => n.stop()); out.disconnect(); }
  };
}

// ---------- cue list ----------
const yt = (name,id,loop,vol=70,fin=3,fout=4) => ({type:'yt', name, src:id, loop, vol, fin, fout});
const bed = (name, src, note, int=50) => ({type:'synth', name, src, note, int, loop:true, vol:70, fin:3, fout:4});
const DEFAULTS = [
  bed('Opening','Hope at dawn','House lights down'),
  bed('Rising tension','Tension drone','A secret is about to come out', 60),
  bed('Confrontation','War drums','The argument breaks out', 70),
  bed('Aftermath','Grief pad','Everyone leaves but one')
];
const $ = id => document.getElementById(id);
const copy = x => JSON.parse(JSON.stringify(x));
// ---------- shows: one per play, each with its own scenes and cue list ----------
// saved as {current, shows:[{id, name, scenes:[{id, name}], cues:[...each with a scene id]}]}
const uid = () => Math.random().toString(36).slice(2, 10);
function newShow(name, starter){
  const sc = {id:uid(), name:'Scene 1'};
  return {id:uid(), name, scenes:[sc], cues: starter ? copy(DEFAULTS).map(c => ({...c, scene:sc.id})) : []};
}
let book = null;
try { book = JSON.parse(localStorage.getItem('odeum.shows')); } catch(e) {}
if (!book || !Array.isArray(book.shows) || !book.shows.length){
  // first run, or a cue list saved by an older version (kept under 'cues', never deleted)
  let old = null; try { old = JSON.parse(localStorage.getItem('cues')); } catch(e) {}
  const s = newShow('My show', !Array.isArray(old));
  if (Array.isArray(old)) s.cues = old.map(c => ({...c, scene:s.scenes[0].id}));
  book = {current:s.id, shows:[s]};
}
let show = book.shows.find(s => s.id === book.current) || book.shows[0];
let cues = show.cues;
const setCues = list => { show.cues = cues = list; };
// every cue belongs to a scene of its show, and the list runs scene by scene
function tidy(){
  if (!show.scenes.length) show.scenes.push({id:uid(), name:'Scene 1'});
  const order = new Map(show.scenes.map((sc,k) => [sc.id,k]));
  cues.forEach(c => { if (!order.has(c.scene)) c.scene = show.scenes[0].id; });
  const sorted = cues.map((c,k) => [c,k]).sort((a,b) => order.get(a[0].scene) - order.get(b[0].scene) || a[1] - b[1]).map(x => x[0]);
  cues.splice(0, cues.length, ...sorted);
}
tidy();
let preview = null, live = [], next = 0, apiReady = false, paused = false, duck = 1, duckTo = 1;
const save = () => { book.current = show.id; try { localStorage.setItem('odeum.shows', JSON.stringify(book)); } catch(e) {} if ($('creditBox').value) setTimeout(showCredits); };
const say = t => { $('msg').textContent = t; };

// live[i] holds the player for cues[i]: level = fade position (0..1)
function apply(i){
  const L = live[i], c = cues[i]; if (!L.p) return;
  const v = L.level * c.vol/100 * $('master').value/100 * duck;
  if (c.type === 'yt'){ if (L.p.setVolume) { L.p.unMute(); L.p.setVolume(Math.round(v*100)); } }
  else if (c.type === 'file') L.p.volume = Math.min(1, Math.max(0, v));
  else L.p.level(v);
}
function ramp(i, to, secs, done){ live[i].ramp = {from:live[i].level, to, t0:performance.now(), ms:secs*1000, done}; }
const clock = s => Math.floor(s/60) + ':' + String(Math.floor(s%60)).padStart(2,'0');
const position = i => cues[i].type === 'yt' ? live[i].p.getCurrentTime() : live[i].p.currentTime;
const length = i => cues[i].type === 'yt' ? live[i].p.getDuration() : live[i].p.duration;
function seek(i, t){ if (cues[i].type === 'yt') live[i].p.seekTo(t,true); else live[i].p.currentTime = t; }
function resume(i){ if (cues[i].type === 'yt') live[i].p.playVideo(); else if (cues[i].type === 'file') live[i].p.play(); }
function ended(i){
  if (i < 0) return;
  const c = cues[i], L = live[i]; if (!L.on) return;
  if (c.loop){ L.cool = performance.now() + 1500; seek(i, c.start || 0); resume(i); return; }
  halt(i); if (c.follow && next === i+1 && next < cues.length) go();
}
let lastTick = performance.now();
function tick(){
  const now = performance.now(), dt = now - lastTick; lastTick = now;
  live.forEach((L,i) => paint(i));
  if (duck !== duckTo){ duck = duckTo > duck ? Math.min(duckTo, duck + dt/1000) : Math.max(duckTo, duck - dt/1000); live.forEach((L,i) => apply(i)); }
  live.forEach((L,i) => {
    if (paused){ if (L.ramp) L.ramp.t0 += dt; return; }
    if (L.wait){ L.wait -= dt; L.time.textContent = 'starts in ' + Math.ceil(Math.max(0,L.wait)/1000) + ' s'; if (L.wait <= 0){ L.wait = 0; start(i); } return; }
    const r = L.ramp;
    if (r){
      const k = r.ms ? Math.min(1,(now-r.t0)/r.ms) : 1;
      L.level = r.from + (r.to-r.from)*k; apply(i);
      if (k === 1){ L.ramp = null; if (r.done) r.done(); }
    }
    if (L.on && cues[i].type !== 'synth'){
      const t = position(i) || 0, end = cues[i].end || 0, total = end || length(i) || 0;
      L.time.textContent = clock(t) + (total ? '  (' + clock(Math.max(0,total-t)) + ' left)' : '');
      if (end && t >= end && now > (L.cool || 0)) ended(i);
    }
  });
}
// ticking from a worker keeps fades smooth when the tab is in the background
new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)']))).onmessage = tick;

function play(i){
  const c = cues[i], L = live[i]; stopPreview();
  if (paused) togglePause();
  if (c.type === 'yt' && !L.ready) return say('YouTube is still loading this cue. Check the internet connection and try again.');
  L.box.classList.add('on'); say('');
  if (c.delay && !L.on) L.wait = c.delay*1000; else start(i);
}
function start(i){
  const c = cues[i], L = live[i];
  if (c.type === 'yt'){
    if (!L.on){ L.p.setPlaybackRate((c.rate ?? 100)/100); L.p.seekTo(c.start || 0,true); L.p.setVolume(0); L.p.playVideo(); }
  } else if (c.type === 'file'){ if (!L.fx){ L.fx = fileFx(L.p); L.fx.intensity((c.int ?? 100)/100); } ctx.resume(); if (!L.on){ L.p.currentTime = c.start || 0; L.p.volume = 0; L.p.play().catch(() => say('Could not play ' + c.src)); } }
  else if (!L.p){ L.p = makeSynth(SYNTHS[c.src]); L.p.intensity((c.int ?? 50)/100); }
  L.on = true; L.fading = false; L.cool = performance.now() + 1500; ramp(i, 1, c.fin);
}
function halt(i){
  // use the player's own type: cues may already be reordered or removed
  const L = live[i], c = {type: L.type}; L.on = false; L.fading = false; L.wait = 0; L.level = 0; L.ramp = null; L.box.classList.remove('on'); L.time.textContent = '';
  if (c.type === 'yt'){ if (L.ready) L.p.stopVideo(); }
  else if (c.type === 'file') L.p.pause();
  else if (L.p){ L.p.stop(); L.p = null; }
}
function fadeOut(i){ const L = live[i]; if (L.wait) halt(i); else if (L.on && !L.fading){ L.fading = true; ramp(i, 0, cues[i].fout, () => halt(i)); } }
function togglePause(){
  paused = !paused; $('pause').textContent = paused ? 'Resume (P)' : 'Pause (P)'; $('pause').classList.toggle('on-btn', paused);
  live.forEach((L,i) => { if (!L.on) return; if (!paused) resume(i); else if (cues[i].type === 'yt') L.p.pauseVideo(); else if (cues[i].type === 'file') L.p.pause(); });
  if (ctx) paused ? ctx.suspend() : ctx.resume();
}
function toggleDuck(){ duckTo = duckTo === 1 ? 0.3 : 1; $('duck').classList.toggle('on-btn', duckTo < 1); }
function panic(){ stopPreview(); if (paused) togglePause(); live.forEach((L,i) => halt(i)); }
function mark(){ live.forEach((L,i) => L.box.classList.toggle('next', i === next)); }
// a cue that plays, or plays next, must not sit in a folded scene
function unfold(i){
  const L = live[i], sec = L && L.box.closest('.scene'); if (!sec || !sec.classList.contains('closed')) return;
  sec.classList.remove('closed'); sec.querySelector('.fold').textContent = '\u25BE';
  const sc = show.scenes.find(x => x.id === cues[i].scene); if (sc){ sc.closed = false; save(); }
}
function go(){
  if (next >= cues.length) return say('End of cue list. Click "Set next" to jump back.');
  const i = next;
  if (cues[i].type === 'yt' && !live[i].ready) return say('Still loading, press GO again in a moment.');
  if (!cues[i].over) live.forEach((L,j) => { if (j !== i) fadeOut(j); });
  play(i); unfold(i); next++; unfold(next); mark();
  if (next < cues.length) live[next].box.scrollIntoView({block:'nearest'});
}

function el(tag, props, parent){ const e = Object.assign(document.createElement(tag), props); if (parent) parent.append(e); return e; }
function render(){
  panic();
  live.forEach(L => { if (L.p && L.p.onended) L.p.onended = null; });
  $('list').innerHTML = ''; live = []; next = 0;
  tidy(); renderTabs();
  const grids = {};
  show.scenes.forEach((sc,k) => {
    const sec = el('section',{className:'scene' + (sc.closed ? ' closed' : '')},$('list'));
    const head = el('div',{className:'scenehead'},sec);
    const n = cues.filter(c => c.scene === sc.id).length;
    el('button',{className:'fold', title:'Show or hide this scene', textContent: sc.closed ? '\u25B8' : '\u25BE', onclick:e => { sc.closed = !sc.closed; sec.classList.toggle('closed', sc.closed); e.target.textContent = sc.closed ? '\u25B8' : '\u25BE'; save(); }},head);
    el('span',{className:'scnum', textContent:'Scene ' + (k+1)},head);
    el('input',{className:'scname', value:sc.name, onchange:e => { sc.name = e.target.value.trim() || 'Scene ' + (k+1); save(); fillScenes(); }},head);
    el('span',{className:'sccount', textContent: n + (n === 1 ? ' cue' : ' cues')},head);
    el('button',{className:'edit', textContent:'+ Add cue here', onclick:() => { $('sceneSel').value = sc.id; document.body.classList.remove('nopanel'); $('url').focus(); say('New cues go to ' + sc.name + '.'); }},head);
    el('button',{className:'edit', textContent:'Clear scene', onclick:() => { if (n && confirm('Remove the ' + n + ' cues in "' + sc.name + '"? The scene stays.')){ setCues(cues.filter(c => c.scene !== sc.id)); save(); render(); } }},head);
    el('button',{className:'edit danger', textContent:'Delete scene', onclick:() => { if (confirm('Delete "' + sc.name + '"' + (n ? ' and its ' + n + ' cues' : '') + '?')){ setCues(cues.filter(c => c.scene !== sc.id)); show.scenes = show.scenes.filter(x => x !== sc); save(); render(); } }},head);
    grids[sc.id] = el('div',{className:'grid'},sec);
    if (!n) el('div',{className:'empty', textContent:'No cues in this scene yet.'},grids[sc.id]);
  });
  el('button',{id:'addScenes', className:'edit', textContent:'+ Add scenes', onclick:addScenes},$('list'));
  fillScenes();
  cues.forEach((c,i) => {
    const box = el('div',{className:'cue ' + c.type},grids[c.scene]);
    const L = live[i] = {box, type:c.type, level:0, on:false, ready:false, p:null};
    const top = el('div',{className:'top'},box);
    el('span',{className:'num', textContent: i < 10 ? (i+1)%10 : ''},top);
    el('input',{className:'name', value:c.name, onchange:e => { c.name = e.target.value; save(); }},top);
    el('span',{className:'kind', textContent:{yt:'YouTube', file:'File', synth:'Built-in'}[c.type]},top);
    el('button',{className:'del edit', title:'Remove this cue', textContent:'\u2715', onclick:() => { if (confirm('Remove "'+c.name+'" from the cue list?')){ halt(i); cues.splice(i,1); save(); render(); } }},top);
    el('input',{className:'note', placeholder:'Play when... (line or action in the script)', value:c.note || '', onchange:e => { c.note = e.target.value; save(); }},box);
    L.btn = el('button',{className:'big', onclick:() => toggleCue(i)},box);
    L.time = el('div',{className:'time'},box);
    L.bar = el('div',{className:'lvl'},el('div',{className:'lvlbox'},box));
    const media = L.media = el('div',{className:'media'},box);
    const r1 = el('div',{className:'row'},box);
    el('button',{textContent:'Stop now', onclick:() => { halt(i); }},r1);
    el('button',{textContent:'Set next', onclick:() => { next = i; mark(); }},r1);
    const r2 = el('div',{className:'row'},box);
    el('span',{textContent:'Volume'},r2);
    const slider = el('input',{type:'range', min:0, max:100, value:c.vol},r2);
    const setVol = v => { c.vol = Math.max(0,Math.min(100,v)); slider.value = c.vol; apply(i); save(); };
    slider.oninput = () => setVol(+slider.value);
    el('button',{textContent:'Softer', onclick:() => swell(-15)},r2);
    el('button',{textContent:'Stronger', onclick:() => swell(15)},r2);
    let anim;
    function swell(d){ clearInterval(anim); const from = c.vol, t0 = Date.now();
      anim = setInterval(() => { const k = Math.min(1,(Date.now()-t0)/2000); setVol(Math.round(from+d*k)); if (k === 1) clearInterval(anim); },100); }
    if (c.type === 'synth'){
      const r = el('div',{className:'row'},box); el('span',{textContent:'Intensity'},r);
      el('input',{type:'range', min:0, max:100, value:c.int ?? 50, oninput:e => { c.int = +e.target.value; if (L.p) L.p.intensity(c.int/100); save(); }},r);
    } else if (c.type === 'file'){
      const r = el('div',{className:'row'},box); el('span',{textContent:'Intensity'},r);
      el('input',{type:'range', min:0, max:100, value:c.int ?? 100, oninput:e => { c.int = +e.target.value; if (L.fx) L.fx.intensity(c.int/100); save(); }},r);
    } else {
      // YouTube only offers fixed speeds
      const r = el('div',{className:'row'},box); el('span',{textContent:'Speed'},r);
      const out = el('span',{className:'rate', textContent:((c.rate ?? 100)/100) + 'x'});
      el('input',{type:'range', min:75, max:125, step:25, value:c.rate ?? 100, oninput:e => { c.rate = +e.target.value; out.textContent = (c.rate/100) + 'x'; if (L.ready) L.p.setPlaybackRate(c.rate/100); save(); }},r);
      r.append(out);
    }
    const ed = el('details',{className:'edit'},box); el('summary',{textContent:'Settings'},ed);
    const r3 = el('div',{className:'row'},ed);
    for (const [label,key] of [['Fade in (s)','fin'],['Fade out (s)','fout']]){
      el('span',{textContent:label},r3); el('input',{type:'number', min:0, max:60, value:c[key], onchange:e => { c[key] = Math.max(0,+e.target.value||0); save(); }},r3);
    }
    const lb = el('label',{},r3);
    el('input',{type:'checkbox', checked:c.loop, onchange:e => { c.loop = e.target.checked; save(); }},lb); lb.append(' Loop');
    const r4 = el('div',{className:'row'},ed);
    for (const [label,key] of [['Delay (s)','delay'], ...(c.type === 'synth' ? [] : [['Start at (s)','start'],['Stop at (s)','end']])]){
      el('span',{textContent:label},r4); el('input',{type:'number', min:0, value:c[key] || 0, onchange:e => { c[key] = Math.max(0,+e.target.value||0); save(); }},r4);
    }
    const r5 = el('div',{className:'row'},ed);
    for (const [label,key] of [['Play over other cues','over'], ...(c.type === 'synth' ? [] : [['GO next when it ends','follow']])]){
      const l = el('label',{},r5); el('input',{type:'checkbox', checked:!!c[key], onchange:e => { c[key] = e.target.checked; save(); }},l); l.append(' ' + label);
    }
    if (c.type !== 'synth') el('input',{className:'note', placeholder:'Credit (filled in automatically for known tracks)', value:c.creditLine || '', onchange:e => { c.creditLine = e.target.value.trim(); save(); }},ed);
    const r6 = el('div',{className:'row'},ed);
    el('button',{textContent:'Move earlier', onclick:() => { if (i && cues[i-1].scene === c.scene){ [cues[i-1],cues[i]] = [cues[i],cues[i-1]]; save(); render(); } }},r6);
    el('button',{textContent:'Move later', onclick:() => { if (i < cues.length-1 && cues[i+1].scene === c.scene){ [cues[i+1],cues[i]] = [cues[i],cues[i+1]]; save(); render(); } }},r6);
    const r7 = el('div',{className:'row'},ed); el('span',{textContent:'Scene'},r7);
    const scSel = el('select',{onchange:e => { c.scene = e.target.value; save(); render(); }},r7);
    show.scenes.forEach(sc => el('option',{value:sc.id, textContent:sc.name, selected:sc.id === c.scene},scSel));
    if (c.type === 'synth') media.textContent = 'Built-in sound: ' + c.src;
    else if (c.type === 'file'){
      media.textContent = c.src;
      L.p = new Audio('sounds/' + encodeURIComponent(c.src)); L.p.onended = () => ended(live.indexOf(L));
    } else { media.textContent = 'YouTube: loading...'; L.hold = el('div',{className:'ythold'},box); if (apiReady) makeYT(i); }
  });
  // show mode stays in force after a redraw: read-only fields keep Space working as GO
  const locked = document.body.classList.contains('show');
  document.querySelectorAll('.name,.note,.scname').forEach(x => x.readOnly = locked);
  mark();
}
// one big button per cue: label follows the cue's state
function paint(i){
  const L = live[i]; if (!L || !L.btn) return;
  const state = L.wait ? 'wait' : L.fading ? 'fading' : L.on ? 'on' : 'off';
  if (L.state !== state){
    L.state = state;
    L.btn.textContent = {off:'\u25B6  Play', on:'\u25A0  Fade out', fading:'\u25A0  Fading out...', wait:'\u25A0  Cancel'}[state];
    L.box.classList.toggle('fading', state === 'fading');
  }
  L.bar.style.width = Math.round(L.level*100) + '%';
}
// press a cue: it replaces whatever is playing (unless it is set to play over); press again to fade it out
function toggleCue(i){
  const L = live[i], c = cues[i];
  if (L.wait || (L.on && !L.fading)) return fadeOut(i);
  if (c.type === 'yt' && !L.ready) return say('YouTube is still loading this cue. Check the internet connection and try again.');
  if (!c.over) live.forEach((M,j) => { if (j !== i) fadeOut(j); });
  play(i); unfold(i); next = i+1; mark();
}
function makeYT(i){
  const L = live[i], c = cues[i], slot = el('div',{}); L.hold.append(slot);
  L.p = new YT.Player(slot, {width:'100%', height:'200', videoId:c.src, playerVars:{playsinline:1, rel:0, controls:0, disablekb:1},
    events:{
      onReady:() => { L.ready = true; const d = L.p.getVideoData && L.p.getVideoData(); L.media.textContent = 'YouTube: ' + ((d && d.title) || c.src); },
      onStateChange:e => {
        if (e.data === YT.PlayerState.ENDED) ended(live.indexOf(L));
        // started by the video's own click, not by Odeum: stop it
        if (e.data === YT.PlayerState.PLAYING && !L.on && !L.wait) L.p.pauseVideo();
      },
      onError:e => say('YouTube error ' + e.data + ' on "' + c.name + '". The video may be removed or not allow embedding.')
    }});
}
window.onYouTubeIframeAPIReady = () => { apiReady = true; cues.forEach((c,i) => { if (c.type === 'yt') makeYT(i); }); };

// new cues go to the scene picked in the Add panel
const add = c => { c.scene = $('sceneSel').value || show.scenes[show.scenes.length-1].id; cues.push(c); save(); render(); };
function fillScenes(){
  const sel = $('sceneSel'), keep = sel.value; sel.innerHTML = '';
  show.scenes.forEach(sc => el('option',{value:sc.id, textContent:sc.name},sel));
  sel.value = show.scenes.some(sc => sc.id === keep) ? keep : show.scenes[show.scenes.length-1].id;
}
const names = text => String(text || '').split(/[,\n]/).map(x => x.trim()).filter(Boolean);
function addScenes(){
  const list = names(prompt('Names of the new scenes (separate several with commas):', 'Scene ' + (show.scenes.length+1)));
  if (!list.length) return;
  list.forEach(name => show.scenes.push({id:uid(), name}));
  $('sceneSel').value = ''; save(); render(); $('sceneSel').value = show.scenes[show.scenes.length-1].id;
}
function renderTabs(){
  const bar = $('shows'); bar.innerHTML = '';
  el('span',{className:'tabs-label', textContent:'Shows'},bar);
  book.shows.forEach(s => el('button',{className:'tab' + (s === show ? ' active' : ''), textContent:s.name + ' (' + s.cues.length + ')', onclick:() => openShow(s)},bar));
  el('button',{className:'edit', textContent:'+ New shows', onclick:newShows},bar);
  el('button',{className:'edit', textContent:'Rename', onclick:() => { const n = prompt('New name for this show:', show.name); if (n && n.trim()){ show.name = n.trim(); save(); renderTabs(); } }},bar);
  el('button',{className:'edit danger', textContent:'Delete show', onclick:deleteShow},bar);
}
// switching shows stops whatever is playing
function openShow(s){
  if (s === show) return;
  if (live.some(L => L.on || L.wait) && !confirm('Music is playing. Stop it and open "' + s.name + '"?')) return;
  panic(); show = s; cues = s.cues; save(); render(); say('Opened ' + s.name + '.'); }
function newShows(){
  const list = names(prompt('Names of the new shows (separate several with commas):', ''));
  if (!list.length) return;
  const made = list.map(n => newShow(n, false));
  book.shows.push(...made); panic(); show = made[0]; cues = show.cues; save(); render();
  say(made.length === 1 ? 'Created ' + made[0].name + '.' : 'Created ' + made.length + ' shows.');
}
function deleteShow(){
  if (!confirm('Delete the show "' + show.name + '" with its ' + show.scenes.length + ' scenes and ' + cues.length + ' cues? Export it first if you want to keep it.')) return;
  panic(); book.shows = book.shows.filter(s => s !== show);
  if (!book.shows.length) book.shows.push(newShow('My show', false));
  show = book.shows[0]; cues = show.cues; save(); render();
}
$('go').onclick = go;
$('panel').onclick = () => document.body.classList.toggle('nopanel');
$('pause').onclick = togglePause; $('duck').onclick = toggleDuck; $('panic').onclick = panic;
$('show').onchange = e => { document.body.classList.toggle('show', e.target.checked); document.querySelectorAll('.name,.note,.scname').forEach(x => x.readOnly = e.target.checked); e.target.blur(); };
$('upload').onchange = async e => {
  for (const f of e.target.files){
    say('Adding ' + f.name + '...');
    const r = await fetch('upload', {method:'POST', headers:{'X-Filename':encodeURIComponent(f.name)}, body:f}).catch(() => null);
    if (!r || !r.ok){ say('Could not add ' + f.name + '. Use mp3, ogg, wav, flac, m4a or opus.'); continue; }
    const name = await r.json(); el('option',{textContent:name},$('files'));
    add({type:'file', name, src:name, loop:false, vol:70, fin:2, fout:3}); say('Added ' + name);
  }
  e.target.value = '';
};
$('stop').onclick = () => { stopPreview(); live.forEach((L,i) => fadeOut(i)); };
$('master').oninput = () => { if (preview) preview.volume = $('master').value/100; live.forEach((L,i) => apply(i)); };
document.addEventListener('keydown', e => {
  if (e.target.matches('input:not([type=range]):not([type=checkbox]),select')) return;
  if (e.code === 'Space'){ e.preventDefault(); if (!e.repeat) go(); }
  if (e.code === 'Escape') e.shiftKey ? panic() : $('stop').click();
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyP') togglePause();
  if (e.code === 'KeyD') toggleDuck();
  if (/^[0-9]$/.test(e.key)){ const k = (+e.key+9)%10; if (live[k]) toggleCue(k); }
});
document.addEventListener('click', e => { if (e.target.matches('button')) e.target.blur(); });
Object.keys(SYNTHS).forEach(n => el('option',{textContent:n},$('synth')));
fetch('sounds.json').then(r => r.json()).then(list => list.forEach(n => el('option',{textContent:n},$('files')))).catch(() => {});
$('addYT').onclick = () => {
  const m = $('url').value.match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/)([\w-]{11})/);
  if (!m) return say('That does not look like a YouTube link.');
  add(yt('New YouTube cue', m[1], true)); $('url').value = '';
};
$('addSynth').onclick = () => add({type:'synth', name:$('synth').value, src:$('synth').value, loop:true, vol:70, fin:3, fout:4});
$('addFile').onclick = () => $('files').value ? add({type:'file', name:$('files').value, src:$('files').value, loop:true, vol:70, fin:3, fout:4}) : say('No files in the sounds folder yet.');
const download = (data, name) => el('a',{href:URL.createObjectURL(new Blob([JSON.stringify(data,null,1)])), download:name}).click();
const fileName = n => (String(n).replace(/[^\w\- ]+/g,'').trim() || 'show') + '.json';
$('save').onclick = () => download({odeum:'show', name:show.name, scenes:show.scenes, cues}, fileName(show.name));
$('saveAll').onclick = () => download({odeum:'shows', shows:book.shows}, 'odeum-all-shows.json');
const goodCues = list => Array.isArray(list) && list.every(c => c && ['yt','file','synth'].includes(c.type) && (c.type !== 'synth' || SYNTHS[c.src]));
// import makes new shows and never overwrites one: a plain cue array (older format), one show, or all shows
function importShow(data, fallbackName){
  if (Array.isArray(data)){ if (!goodCues(data)) throw 0; const s = newShow(fallbackName, false); s.cues = copy(data); return [s]; }
  if (data && data.odeum === 'shows' && Array.isArray(data.shows)) return data.shows.flatMap(x => importShow(x, x.name || fallbackName));
  if (data && goodCues(data.cues)){
    const s = {id:uid(), name:String(data.name || fallbackName), scenes:[], cues:copy(data.cues)};
    const ids = new Map();
    (Array.isArray(data.scenes) ? data.scenes : []).forEach(sc => { const id = uid(); ids.set(sc.id, id); s.scenes.push({id, name:String(sc.name || 'Scene')}); });
    if (!s.scenes.length) s.scenes.push({id:uid(), name:'Scene 1'});
    s.cues.forEach(c => { c.scene = ids.get(c.scene) || s.scenes[0].id; });
    return [s];
  }
  throw 0;
}
$('load').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  try {
    const made = importShow(JSON.parse(await f.text()), f.name.replace(/\.json$/i,''));
    if (!made.length) throw 0;
    panic(); book.shows.push(...made); show = made[0]; cues = show.cues; save(); render();
    say('Imported ' + (made.length === 1 ? made[0].name : made.length + ' shows') + '.');
  } catch(err){ say('That file is not a cue list.'); }
};
$('clear').onclick = () => { if (cues.length && confirm('Remove all ' + cues.length + ' cues from "' + show.name + '"? Export the cue list first if you want to keep it.')){ panic(); setCues([]); save(); render(); } };
$('reset').onclick = () => { if (confirm('Replace the cues of "' + show.name + '" with the starter cues?')){ panic(); setCues(copy(DEFAULTS).map(c => ({...c, scene:show.scenes[0].id}))); save(); render(); } };
render();

// ---------- music library: catalog from incompetech.com, CC BY 4.0 ----------
const BASE = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/';
let library = [], shown = [], stopBulk = false;
const libSay = t => { $('libStatus').textContent = t; };
const moods = t => String(t.feel || '').split(',').map(x => x.trim()).filter(Boolean);
function stopPreview(){ if (preview){ preview.pause(); preview = null; } }
async function getTrack(t){
  const r = await fetch('track', {method:'POST', headers:{'X-Filename':encodeURIComponent(t.filename)}}).catch(() => null);
  if (!r || !r.ok) return false;
  if (![...$('files').options].some(o => o.textContent === t.filename)) el('option',{textContent:t.filename},$('files'));
  return true;
}
// rank: tracks matching more search words come first; title matches count most
function score(t, words){
  const f = [[t.title,6],[t.feel,4],[t.instruments,3],[t.genre,1],[t.description,2]].map(([x,w]) => [String(x || '').toLowerCase(), w]);
  let total = 0;
  for (const w of words){
    let best = 0;
    for (const [x,wt] of f) if (x.includes(w)) best = Math.max(best, wt * (new RegExp('\\b' + w.replace(/[^\w]/g,'')).test(x) ? 2 : 1));
    if (best) total += 100 + best;
  }
  return words.length ? total : 1;
}
let ovTimer = null, ovSeq = 0;
function libRow(parent, title, info, previewUrl, addFn, tag){
  const row = el('div',{className:'row'},parent);
  el('button',{textContent:'Preview', onclick:() => { stopPreview(); preview = new Audio(previewUrl); preview.volume = $('master').value/100; preview.play().catch(() => libSay('Could not play the preview.')); }},row);
  el('button',{textContent:'Add as cue', onclick:async () => {
    libSay('Downloading ' + title + '...'); stopPreview();
    if (await addFn()) libSay('Added ' + title + ' at the end of the cue list.'); else libSay('Download failed for ' + title);
  }},row);
  if (tag) el('span',{className:'lic', textContent:tag},row);
  el('span',{className:'libt', textContent:title},row);
  el('span',{className:'libi', textContent:info},row);
}
function listLibrary(){
  const q = $('libSearch').value.toLowerCase().trim(), m = $('libMood').value;
  const words = q.split(/\s+/).filter(Boolean);
  shown = library.filter(t => !m || moods(t).includes(m)).map(t => [t, words.length ? score(t, words) : 1]).filter(x => x[1]).sort((a,b) => b[1]-a[1]).map(x => x[0]);
  $('libList').innerHTML = '';
  el('div',{className:'libh', textContent:'Kevin MacLeod: ' + shown.length + ' tracks' + (shown.length > 40 ? ' (best 40 shown)' : '')},$('libList'));
  shown.slice(0,40).forEach(t => libRow($('libList'), t.title, (t.length || '').replace(/^00:/,'') + '  ' + (t.feel || ''), BASE + encodeURIComponent(t.filename), async () => {
    if (!await getTrack(t)) return false;
    add({type:'file', name:t.title, src:t.filename, loop:true, vol:70, fin:3, fout:4, credit:t.title}); return true;
  }, 'CC BY'));
  libSay('');
  el('div',{className:'libh', id:'ovHead', textContent: words.length ? 'Openverse: searching...' : 'Openverse: type a search to look through hundreds of thousands of free tracks'},$('libList'));
  el('div',{id:'ovList'},$('libList'));
  clearTimeout(ovTimer);
  if (words.length) ovTimer = setTimeout(() => searchOpenverse(q), 400);
}
// Openverse: Creative Commons audio from Jamendo, Freesound, Wikimedia and others
async function searchOpenverse(q){
  const seq = ++ovSeq;
  const url = 'ovsearch?q=' + encodeURIComponent(q) + ($('libPaid').checked ? '&paid=1' : '');
  let data = null;
  try { const r = await fetch(url); if (r.ok) data = await r.json(); } catch(e) {}
  if (seq !== ovSeq || !$('ovHead')) return;
  if (!data) return $('ovHead').textContent = 'Openverse: could not search (check the internet connection, or wait a minute if you searched a lot).';
  $('ovHead').textContent = 'Openverse: ' + data.result_count.toLocaleString() + ' results' + (data.result_count > 20 ? ' (best 20 shown)' : '');
  data.results.forEach(t => {
    const secs = Math.round((t.duration || 0)/1000);
    const info = (secs ? clock(secs) + '  ' : '') + 'by ' + (t.creator || 'unknown') + '  (' + t.source + ')';
    libRow($('ovList'), t.title || 'Untitled', info, t.url, async () => {
      const r = await fetch('ovtrack', {method:'POST', headers:{'X-Openverse-Id':t.id}}).catch(() => null);
      if (!r || !r.ok) return false;
      const name = await r.json();
      if (![...$('files').options].some(o => o.textContent === name)) el('option',{textContent:name},$('files'));
      add({type:'file', name:t.title || name, src:name, loop:true, vol:70, fin:3, fout:4, creditLine:t.attribution}); return true;
    }, (t.license || '').toUpperCase().replace('CC0','CC0').replace(/^(BY|SAMPLING)/,'CC $1') );
  });
}
async function openLibrary(){
  if (!library.length){
    libSay('Loading the catalog...');
    const r = await fetch('catalog').catch(() => null);
    if (!r || !r.ok) return libSay('Could not load the catalog. Check the internet connection.');
    library = await r.json();
    [...new Set(library.flatMap(moods))].sort().forEach(m => el('option',{textContent:m},$('libMood')));
  }
  listLibrary();
}
$('libOpen').onclick = openLibrary;
// typing a search opens the library by itself
$('libSearch').oninput = $('libMood').onchange = $('libPaid').onchange = () => { library.length ? listLibrary() : openLibrary(); };
$('libStop').onclick = () => { stopBulk = true; stopPreview(); };
$('libAll').onclick = async () => {
  const batch = shown.slice(0,100);
  if (!batch.length) return libSay('Open the library first.');
  if (!confirm('Download ' + batch.length + ' tracks? Each is usually several MB.')) return;
  stopBulk = false; let done = 0, failed = 0;
  for (const t of batch){
    if (stopBulk) break;
    libSay('Downloading ' + (done+failed+1) + ' of ' + batch.length + ': ' + t.title);
    (await getTrack(t)) ? done++ : failed++;
  }
  libSay(done + ' tracks are in the sounds folder' + (failed ? ', ' + failed + ' failed' : '') + '.');
};
// ---------- automatic credits, built from whatever is in the cue list ----------
const macleod = t => '"' + t + '" by Kevin MacLeod (incompetech.com), licensed under CC BY 4.0, https://creativecommons.org/licenses/by/4.0/';

let fileTitles = {};
function creditText(){
  const lines = new Set(), unknown = new Set();
  cues.forEach(c => {
    if (c.type === 'synth') return;
    const title = c.credit || fileTitles[c.src];
    const line = c.creditLine || (title ? macleod(title) : '');
    line ? lines.add(line) : unknown.add(c.name);
  });
  let text = 'MUSIC CREDITS\n' + ([...lines].join('\n') || '(none yet)');
  if (lines.size) text += '\nSome tracks are looped, trimmed or faded.';
  if (unknown.size) text += '\n\nSTILL NEEDS A CREDIT (type it in the cue\'s Credit box):\n- ' + [...unknown].join('\n- ');
  return text;
}
const showCredits = () => { $('creditBox').value = creditText(); };
fetch('catalog.json').then(r => r.ok ? r.json() : []).then(list => { list.forEach(t => fileTitles[t.filename] = t.title); showCredits(); }).catch(() => {});
$('credits').onclick = () => { showCredits(); $('creditBox').scrollIntoView(); };
$('creditSave').onclick = () => { showCredits(); el('a',{href:URL.createObjectURL(new Blob([creditText()])), download:'music-credits.txt'}).click(); };
showCredits();
