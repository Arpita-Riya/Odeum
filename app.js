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
let cues;
try { cues = JSON.parse(localStorage.getItem('cues')); } catch(e) {}
if (!Array.isArray(cues)) cues = copy(DEFAULTS);
let preview = null, live = [], next = 0, apiReady = false, paused = false, duck = 1, duckTo = 1;
const save = () => { try { localStorage.setItem('cues', JSON.stringify(cues)); } catch(e) {} if ($('creditBox').value) setTimeout(showCredits); };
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
    if (!L.on){ L.p.seekTo(c.start || 0,true); L.p.setVolume(0); L.p.playVideo(); }
  } else if (c.type === 'file'){ if (!L.on){ L.p.currentTime = c.start || 0; L.p.volume = 0; L.p.play().catch(() => say('Could not play ' + c.src)); } }
  else if (!L.p){ L.p = makeSynth(SYNTHS[c.src]); L.p.intensity((c.int ?? 50)/100); }
  L.on = true; L.fading = false; L.cool = performance.now() + 1500; ramp(i, 1, c.fin);
}
function halt(i){
  const c = cues[i], L = live[i]; L.on = false; L.fading = false; L.wait = 0; L.level = 0; L.ramp = null; L.box.classList.remove('on'); L.time.textContent = '';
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
function go(){
  if (next >= cues.length) return say('End of cue list. Click "Set next" to jump back.');
  const i = next;
  if (cues[i].type === 'yt' && !live[i].ready) return say('Still loading, press GO again in a moment.');
  if (!cues[i].over) live.forEach((L,j) => { if (j !== i) fadeOut(j); });
  play(i); next++; mark();
  if (next < cues.length) live[next].box.scrollIntoView({block:'nearest'});
}

function el(tag, props, parent){ const e = Object.assign(document.createElement(tag), props); if (parent) parent.append(e); return e; }
function render(){
  panic();
  live.forEach(L => { if (L.p && L.p.onended) L.p.onended = null; });
  $('list').innerHTML = ''; live = []; next = 0;
  cues.forEach((c,i) => {
    const box = el('div',{className:'cue ' + c.type},$('list'));
    const L = live[i] = {box, level:0, on:false, ready:false, p:null};
    const top = el('div',{className:'top'},box);
    el('span',{className:'num', textContent: i < 10 ? (i+1)%10 : ''},top);
    el('input',{className:'name', value:c.name, onchange:e => { c.name = e.target.value; save(); }},top);
    el('span',{className:'kind', textContent:{yt:'YouTube', file:'File', synth:'Built-in'}[c.type]},top);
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
    el('button',{textContent:'Move earlier', onclick:() => { if (i){ [cues[i-1],cues[i]] = [cues[i],cues[i-1]]; save(); render(); } }},r6);
    el('button',{textContent:'Move later', onclick:() => { if (i < cues.length-1){ [cues[i+1],cues[i]] = [cues[i],cues[i+1]]; save(); render(); } }},r6);
    el('button',{textContent:'Delete', onclick:() => { if (confirm('Delete "'+c.name+'"?')){ halt(i); cues.splice(i,1); save(); render(); } }},r6);
    if (c.type === 'synth') media.textContent = 'Built-in sound: ' + c.src;
    else if (c.type === 'file'){
      media.textContent = c.src;
      L.p = new Audio('sounds/' + encodeURIComponent(c.src)); L.p.onended = () => ended(live.indexOf(L));
    } else { media.textContent = 'Loading YouTube...'; if (apiReady) makeYT(i); }
  });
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
  play(i); next = i+1; mark();
}
function makeYT(i){
  const L = live[i], c = cues[i], slot = el('div',{}); L.media.textContent = ''; L.media.append(slot);
  L.p = new YT.Player(slot, {width:'100%', height:'200', videoId:c.src, playerVars:{playsinline:1, rel:0, controls:0, disablekb:1},
    events:{
      onReady:() => { L.ready = true; },
      onStateChange:e => {
        if (e.data === YT.PlayerState.ENDED) ended(live.indexOf(L));
        // started by the video's own click, not by Odeum: stop it
        if (e.data === YT.PlayerState.PLAYING && !L.on && !L.wait) L.p.pauseVideo();
      },
      onError:e => say('YouTube error ' + e.data + ' on "' + c.name + '". The video may be removed or not allow embedding.')
    }});
}
window.onYouTubeIframeAPIReady = () => { apiReady = true; cues.forEach((c,i) => { if (c.type === 'yt') makeYT(i); }); };

const add = c => { cues.push(c); save(); render(); };
$('go').onclick = go;
$('panel').onclick = () => document.body.classList.toggle('nopanel');
$('pause').onclick = togglePause; $('duck').onclick = toggleDuck; $('panic').onclick = panic;
$('show').onchange = e => { document.body.classList.toggle('show', e.target.checked); document.querySelectorAll('.name,.note').forEach(x => x.readOnly = e.target.checked); e.target.blur(); };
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
$('save').onclick = () => { const a = el('a',{href:URL.createObjectURL(new Blob([JSON.stringify(cues,null,1)])), download:'cues.json'}); a.click(); };
$('load').onchange = async e => {
  try { const data = JSON.parse(await e.target.files[0].text());
    if (!data.every(c => ['yt','file','synth'].includes(c.type) && (c.type !== 'synth' || SYNTHS[c.src]))) throw 0;
    live.forEach((L,i) => halt(i)); cues = data; save(); render();
  } catch(err){ say('That file is not a cue list.'); }
};
$('reset').onclick = () => { if (confirm('Replace the current list with the starter cues?')){ live.forEach((L,i) => halt(i)); cues = copy(DEFAULTS); save(); render(); } };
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
function listLibrary(){
  const q = $('libSearch').value.toLowerCase(), m = $('libMood').value;
  shown = library.filter(t => (!m || moods(t).includes(m)) && [t.title,t.feel,t.instruments,t.genre,t.description].join(' ').toLowerCase().includes(q));
  $('libList').innerHTML = '';
  libSay(shown.length + ' tracks' + (shown.length > 60 ? ', showing the first 60. Search or pick a mood to narrow.' : ''));
  shown.slice(0,60).forEach(t => {
    const row = el('div',{className:'row'},$('libList'));
    el('button',{textContent:'Preview', onclick:() => { stopPreview(); preview = new Audio(BASE + encodeURIComponent(t.filename)); preview.volume = $('master').value/100; preview.play().catch(() => libSay('Could not play the preview.')); }},row);
    el('button',{textContent:'Add as cue', onclick:async () => {
      libSay('Downloading ' + t.title + '...'); stopPreview();
      if (!await getTrack(t)) return libSay('Download failed for ' + t.title);
      cues.push({type:'file', name:t.title, src:t.filename, loop:true, vol:70, fin:3, fout:4, credit:t.title});
      save(); render(); libSay('Added ' + t.title + ' at the end of the cue list.');
    }},row);
    el('span',{textContent:t.title + '  |  ' + (t.length || '') + '  |  ' + (t.feel || '')},row);
  });
}
$('libOpen').onclick = async () => {
  if (!library.length){
    libSay('Loading the catalog...');
    const r = await fetch('catalog').catch(() => null);
    if (!r || !r.ok) return libSay('Could not load the catalog. Check the internet connection.');
    library = await r.json();
    [...new Set(library.flatMap(moods))].sort().forEach(m => el('option',{textContent:m},$('libMood')));
  }
  listLibrary();
};
$('libSearch').oninput = $('libMood').onchange = () => { if (library.length) listLibrary(); };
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
