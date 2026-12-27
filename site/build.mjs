/**
 * Builds the site into _site/<slug>/. The name and the slug are in site/site.json.
 *   node site/build.mjs
 * It reads artists/ and gear/, and stops with a message when something in them doesn't add up.
 */
import {readFileSync as read, writeFileSync, mkdirSync, rmSync, readdirSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const TOP = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(TOP, '_site');
const txt = p => read(join(TOP, p), 'utf8'), json = p => JSON.parse(txt(p));
const fail = m => { throw new Error(m); };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SITE = json('site/site.json'), GEAR = json('gear/gear.json'), KINDS = json('gear/kinds.json'), SOURCES = json('gear/sources.json');
const BASIS = {
  documented: ['Documented', 'From photos of the rig, the crew or an interview.'],
  recreated: ['Recreated', 'Dialled in by someone else to match the sound.'],
  estimate: ['Starting point', 'A suggestion. No source gives this setting.'],
};

for (const [id, g] of Object.entries(GEAR)) if (!KINDS.some(k => k.id === g.kind)) fail(`gear/gear.json: ${id} has no kind from gear/kinds.json`);

/* ---------- Settings: turning "2:00", "50-60%" or "max" into a knob position ---------- */

/** A knob turns from 7 o'clock (-150 degrees) to 5 o'clock (150 degrees). */
const SWEEP = 150;
const clock = deg => { const q = Math.round((((deg + 360) % 360) / 30) * 4) / 4, h = Math.floor(q) % 12 || 12; return `${h}:${String((q % 1) * 60).padStart(2, '0')}`; };
const ten = deg => String(Math.round((deg + SWEEP) / (2 * SWEEP) * 100) / 10);
function degrees(v, where){
  let m;
  if (v === 'max') return SWEEP;
  if (v === 'min') return -SWEEP;
  if ((m = v.match(/^(\d+):(\d\d)$/))){ let d = (m[1] % 12) * 30 + m[2] / 2; if (d > 180) d -= 360; if (Math.abs(d) > SWEEP) fail(`${where}: ${v} is outside a knob's travel, 7:00 to 5:00`); return d; }
  if ((m = v.match(/^([\d.]+)%$/))) return m[1] / 100 * 2 * SWEEP - SWEEP;
  if ((m = v.match(/^([\d.]+)\/12$/))) return (m[1] - 1) / 11 * 2 * SWEEP - SWEEP;
  return fail(`${where}: can't read the value "${v}"`);
}
/** "e:" marks a value that is only a suggestion, "~" one that was hard to read, "?" one that nobody knows. */
function position(raw, basis, where){
  if (raw === undefined || raw === '?') return {unknown: true};
  const guess = raw.startsWith('e:'), v = raw.replace(/^e:/, ''), rough = v.startsWith('~'), w = v.replace(/^~/, '');
  const pc = w.match(/^([\d.]+)-([\d.]+)%$/), [a, b] = pc ? [pc[1] + '%', pc[2] + '%'] : w.split('-');
  const from = degrees(a, where), to = b ? degrees(b, where) : from;
  const say = f => (rough ? 'about ' : '') + (from === to ? f(from) : `${f(from)} to ${f(to)}`);
  return {from, to, basis: guess ? 'estimate' : basis, clock: w === 'max' ? 'Max' : w === 'min' ? 'Min' : say(clock), ten: say(ten)};
}

/* ---------- Artists, their settings and tones ---------- */

const slugs = d => readdirSync(join(TOP, d), {withFileTypes: true}).filter(e => !e.name.startsWith('.'));
const ARTISTS = slugs('artists').filter(e => e.isDirectory()).map(({name: id}) => {
  const a = {id, ...json(`artists/${id}/artist.json`)}, at = `artists/${id}/settings.json`;
  a.settings = Object.fromEntries(Object.entries(json(at)).map(([k, s]) => {
    const g = GEAR[s.gear] || fail(`${at}: ${k} uses ${s.gear}, which is not in gear/gear.json`), names = [...g.knobs || [], ...g.sliders || [], ...g.switches || []];
    if (!BASIS[s.basis]) fail(`${at}: ${k} needs a basis: ${Object.keys(BASIS).join(', ')}`);
    if (s.basis !== 'estimate' && !SOURCES[s.source]) fail(`${at}: ${k} needs a source from gear/sources.json`);
    if (s.source && !SOURCES[s.source]) fail(`${at}: ${k} names an unknown source, ${s.source}`);
    for (const n of Object.keys(s.values)) if (!names.includes(n)) fail(`${at}: ${k} sets "${n}", but ${s.gear} has ${names.join(', ')}`);
    return [k, {id: k, artist: a, ...s}];
  }));
  const pick = (gear, id, where) => {
    if (id === null) return undefined;
    if (id) return a.settings[id]?.gear === gear ? a.settings[id] : fail(`${where}: ${id} is not a setting of ${gear}`);
    const all = Object.values(a.settings).filter(s => s.gear === gear);
    return all.length < 2 ? all[0] : fail(`${where}: ${gear} has several settings, so say which one`);
  };
  a.tones = slugs(`artists/${id}/tones`).filter(e => e.name.endsWith('.json')).map(({name}) => {
    const where = `artists/${id}/tones/${name}`, t = {slug: name.slice(0, -5), artist: a, ...json(where)};
    t.era = a.eras.find(e => e.id === t.heard) || fail(`${where}: "heard" must be one of the artist's eras`);
    const amps = l => l.map(k => a.settings[k] ? {gear: a.settings[k].gear, setting: a.settings[k]} : GEAR[k] ? {gear: k} : fail(`${where}: ${k} is neither a setting nor gear`));
    t.parts = t.parts.map(p => ({...p, voice: a.voices[p.by] || fail(`${where}: no voice called ${p.by} in artist.json`), amps: amps(p.amps || t.amps),
      chain: p.chain.map(x => { const [gear, note, set] = [x].flat(); if (!GEAR[gear]) fail(`${where}: ${gear} is not in gear/gear.json`); return {gear, note, setting: pick(gear, set, where)}; })}));
    t.gear = [...new Set(t.parts.flatMap(p => p.chain.map(c => c.gear)))];
    t.amped = [...new Set(t.parts.flatMap(p => p.amps.map(c => c.gear)))];
    const used = t.parts.flatMap(p => [p.voice.source, ...[...p.chain, ...p.amps].map(c => c.setting?.source)]);
    t.sources = [...new Set([...used, ...(t.sources || [])].filter(Boolean))];
    for (const s of t.sources) if (!SOURCES[s]) fail(`${where}: no source called ${s}`);
    t.path = `${id}/${t.slug}/`;
    return t;
  }).sort((x, y) => a.eras.indexOf(x.era) - a.eras.indexOf(y.era) || x.year - y.year || x.title.localeCompare(y.title));
  return a;
}).sort((x, y) => x.order - y.order);
const TONES = ARTISTS.flatMap(a => a.tones);

/* ---------- Drawing the gear ---------- */

const at = (deg, r) => { const t = deg * Math.PI / 180; return `${(40 + r * Math.sin(t)).toFixed(1)} ${(40 - r * Math.cos(t)).toFixed(1)}`; };
const RING = 32, arc = (from, to) => to - from > 1 ? `M${at(from, RING)}A${RING} ${RING} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to, RING)}` : '';
/** The dot that marks a setting. Full, half and empty say how sure it is. */
const dot = (x, y, basis) => `<g class="dot" transform="translate(${x} ${y})"><circle r="3.4"/>${basis === 'estimate' ? '' : `<path d="${basis === 'recreated' ? 'M0 -3.4A3.4 3.4 0 0 0 0 3.4Z' : 'M-3.4 0A3.4 3.4 0 1 0 3.4 0A3.4 3.4 0 1 0 -3.4 0Z'}"/>`}</g>`;
/** A knob inside the line of its travel, which breaks where the dot sits. A range is a band instead of a dot. */
function dial(p){
  const svg = s => `<svg class="dial" viewBox="0 0 80 80" aria-hidden="true">${s}</svg>`, cap = '<circle class="cap" cx="40" cy="40" r="24"/>';
  if (p.unknown) return svg(`<path class="travel" d="${arc(-SWEEP, SWEEP)}"/>${cap}<text x="40" y="47" text-anchor="middle">?</text>`);
  const mid = (p.from + p.to) / 2, range = p.from !== p.to, gap = 11;
  return svg(`<path class="travel" d="${arc(-SWEEP, p.from - gap)}${arc(p.to + gap, SWEEP)}"/><g class="turn" style="--to:${mid}deg">${cap}<path class="point" d="M40 19v10"/></g>${range ? `<path class="span" d="${arc(p.from, p.to)}"/>` : dot(...at(mid, RING).split(' '), p.basis)}`);
}
const said = p => p.unknown ? '<span class="v">not known</span>' : `<span class="v"><i class="c">${p.clock}</i><i class="n">${p.ten}</i></span>`;
function face(g, s){
  const v = s?.values || {}, where = s ? `setting ${s.id}` : '';
  if (!s) return '';
  const knobs = (g.knobs || []).map(n => { const p = position(v[n], s.basis, where); return `<li>${dial(p)}<b>${n}</b>${said(p)}</li>`; }).join('');
  const sliders = (g.sliders || []).map(n => { const m = (v[n] || fail(`${where}: ${n} is missing`)).match(/^(e:)?(~)?(-?\d+) dB$/) || fail(`${where}: can't read ${v[n]}`); return `<li><span class="track"><i class="${m[1] ? 'estimate' : s.basis}" style="--y:${50 - m[3] / 15 * 50}%"></i></span><span class="v">${m[3] > 0 ? '+' : ''}${m[3].replace('-', '−')}</span><b>${n}</b></li>`; }).join('');
  const sw = (g.switches || []).filter(n => v[n]).map(n => `<li><b>${n}</b> ${esc(v[n])}</li>`).join('');
  return `${knobs && `<ul class="knobs" style="--k:${g.knobs.length}">${knobs}</ul>`}${sliders && `<ul class="sliders">${sliders}</ul>`}${sw && `<ul class="switches">${sw}</ul>`}`;
}
const credit = (s, up) => { const src = SOURCES[s.source], part = s.basis !== 'estimate' && Object.values(s.values).some(v => v.startsWith('e:')); return `<b class="basis">${part ? 'Partly ' + BASIS[s.basis][0].toLowerCase() : BASIS[s.basis][0]}</b>${src && s.basis !== 'estimate' ? ` <a href="${up}sources/#${s.source}">${esc(src.author)}</a>` : ''}`; };
function unit({gear, note, setting}, up, link = true){
  const g = GEAR[gear], amp = g.kind === 'amp', n = (g.knobs || []).length, size = amp ? 'amp' : g.sliders ? 'mid' : setting && n > 4 ? 'wide' : setting && n ? 'mid' : 'small';
  const head = `<span class="maker">${esc(g.maker)}</span><span class="model">${esc(g.name)}</span>`;
  return `<article class="unit ${size}"><div class="plate" style="--c:${g.color};--i:${g.ink}"><h3>${link ? `<a href="${up}gear/${gear}/">${head}</a>` : head}</h3>${face(g, setting)}${note ? `<p class="${/ ms$/.test(note) ? 'read' : 'remark'}">${esc(note)}</p>` : ''}</div><p class="credit">${setting ? credit(setting, up) : / ms$/.test(note) ? 'Only the delay time is known' : 'Settings not recorded'}</p></article>`;
}
const chips = l => `<span class="chips" aria-hidden="true">${l.map(g => `<i style="--c:${GEAR[g].color}"></i>`).join('')}</span>`;
const row = (t, up, who) => `<li data-a="${t.artist.id}" data-q="${esc([t.title, t.album, t.artist.name, t.tuning, t.guitar, ...[...t.gear, ...t.amped].map(g => GEAR[g].maker + ' ' + GEAR[g].name)].filter(Boolean).join(' ').toLowerCase())}"><a href="${up}${t.path}"><b>${esc(t.title)}</b><span class="from">${who ? `${esc(t.artist.name)}, ` : ''}${esc(t.album)}${/\d{4}$/.test(t.album) ? '' : `, ${t.year}`}</span>${chips([...t.gear, ...t.amped])}</a></li>`;
const LEGEND = `<div class="legend"><p>The dot by each knob says how sure the setting is.</p><ul>${Object.entries(BASIS).map(([k, [n, l]]) => `<li><svg viewBox="-5 -5 10 10" aria-hidden="true">${dot(0, 0, k)}</svg><span><b>${n}.</b> ${l}</span></li>`).join('')}</ul></div>`;
const UNITS = '<div class="units" role="group" aria-label="Show knob positions as"><button type="button" data-dial="clock" aria-pressed="true">Clock</button><button type="button" data-dial="ten" aria-pressed="false">0 to 10</button></div>';

/* ---------- Pages ---------- */

/** The name in two lines, both flush left. */
const LOGO = `<span class="logo">${SITE.logo.map(l => `<span>${esc(l)}</span>`).join(' ')}</span>`;
const files = new Map(), put = (n, d) => files.set(n, Buffer.from(d));
function page(path, title, body, {here = '', artist, about = SITE.description} = {}){
  const up = '../'.repeat(path.split('/').length - 1) || './', cur = n => n === here ? ' aria-current="page"' : '';
  put(path + 'index.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(about)}">
<link rel="icon" href="${up}icon.svg"><link rel="preload" href="${up}fonts/archivo.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="${up}fonts/newsreader.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${up}style.css">
<script>try{document.documentElement.dataset.dial=localStorage.getItem('dial')||'clock'}catch{}document.documentElement.classList.add('js')</script></head>
<body${artist ? ` style="--a:${artist.color};--ai:${artist.ink}"` : ''}>
<a class="skip" href="#main">Skip to the content</a>
<header class="top">${here === 'home' ? '' : `<a class="brand" href="${up}">${LOGO}</a>`}<nav aria-label="Site">${ARTISTS.map(a => `<a href="${up}${a.id}/" style="--a:${a.color}"${cur(a.id)}><i></i>${esc(a.name.split(' ').pop())}</a>`).join('')}<a href="${up}gear/"${cur('gear')}>Gear</a></nav></header>
<main id="main">${body}</main>
<footer><p>© 2026 Igor Octaviano. Not connected to the artists or the makers.</p><p><a href="${up}sources/">Sources</a><a href="${SITE.repo}">Code and data</a></p></footer>
<script src="${up}site.js" defer></script></body></html>`);
}

/** Home: the artists side by side, then every tone. */
{
  const side = a => { const s = a.settings[a.knob.setting], p = position(s.values[a.knob.name], s.basis, a.knob.setting);
    return `<a class="side" href="${a.id}/" style="--a:${a.color};--ai:${a.ink}"><h2>${a.name.split(' ').map(w => `<span>${esc(w)}</span>`).join(' ')}</h2><p class="bands">${esc(a.bands)}</p><figure>${dial(p)}<figcaption>${esc(a.knob.says)}: ${said(p)}</figcaption></figure><p class="go">${a.tones.length} tones</p></a>`; };
  page('', `${SITE.name}: ${SITE.question}`, `<header class="intro-home"><h1>${LOGO}</h1><p>${esc(SITE.question)}</p></header>
<div class="sides">${ARTISTS.map(side).join('')}</div>
<section class="wrap all"><div class="find"><h2>All ${TONES.length} tones</h2><input id="q" type="search" placeholder="Song, pedal or amp" aria-label="Search the tones"></div><p id="none" role="status"></p>
<ul class="rows">${TONES.map(t => row(t, '', true)).join('')}</ul></section>`, {here: 'home'});
}

for (const a of ARTISTS){
  const ampSets = Object.values(a.settings).filter(s => GEAR[s.gear].kind === 'amp'), amps = [...new Set(ampSets.map(s => s.gear))];
  page(`${a.id}/`, `${a.name}: ${SITE.name}`, `<header class="band"><div class="wrap"><h1>${esc(a.name)}</h1><p class="lead">${esc(a.line)}</p></div></header>
<div class="wrap">${a.eras.map(e => [e, a.tones.filter(t => t.era === e)]).filter(([, l]) => l.length).map(([e, l]) => `<section class="era"><header><h2>${esc(e.name)}</h2><p>${esc(e.line)}</p></header><ul class="rows">${l.map(t => row(t, '../')).join('')}</ul></section>`).join('')}
<section class="era"><header><h2>Amp settings</h2><p>Every set of amp settings, side by side.</p></header><ul class="rows">${amps.map(g => { const l = ampSets.filter(s => s.gear === g), y = l.map(s => s.year).filter(Boolean).sort(); return `<li><a href="../gear/${g}/"><b>${esc(GEAR[g].maker)} ${esc(GEAR[g].name)}</b><span class="from">${l.length} setting${l.length > 1 ? 's' : ''}${y.length > 1 ? `, ${y[0]} to ${y.at(-1)}` : ''}</span>${chips([g])}</a></li>`; }).join('')}</ul></section></div>`, {here: a.id, artist: a, about: `${a.name}: pedal and amp settings for ${a.tones.length} tones. ${a.line}`});

  a.tones.forEach((t, i) => {
    const up = '../../', voices = [...new Set(t.parts.map(p => p.voice))];
    const facts = [['Guitar', t.guitar], ['Tuning', t.tuning], ['Cabinet', t.cab], ['Heard on', t.era.live && t.era.name]].filter(([, v]) => v);
    const part = (p, n) => { const notes = [...new Set([...p.chain, ...p.amps].map(c => c.setting).filter(s => s?.note))];
      return `<section class="part" id="part-${n}" aria-label="${esc(p.voice.name)}: ${esc(p.name)}"><h2 class="said">${esc(p.name)} <span>${esc(p.voice.name)}</span></h2>
${p.spc ? `<p class="spc">On the guitar, set the EMG SPC control to ${p.spc.replace('-', ' to ')}.</p>` : ''}
${p.chain.length ? `<ol class="chain${p.loose ? ' loose' : ''}">${p.chain.map(c => `<li>${unit(c, up)}</li>`).join('')}</ol>` : '<p class="straight">No pedals. The guitar goes straight into the amp.</p>'}
<h2 class="into">${p.amps.length > 1 && !p.amps.some(x => x.setting?.basis === 'recreated') ? 'Into these amps together' : p.amps.length > 1 ? 'Into either of these amps' : 'Into the amp'}</h2><div class="amps">${p.amps.map(c => `<div>${c.setting ? `<p class="when">${esc(c.setting.title)}</p>` : ''}${unit(c, up)}</div>`).join('')}</div>
${notes.length ? `<div class="notes"><h2>Good to know</h2><dl>${notes.map(s => `<dt>${esc(GEAR[s.gear].name)}</dt><dd>${esc(s.note)}</dd>`).join('')}</dl></div>` : ''}</section>`; };
    const near = (x, l, c) => x ? `<a class="${c}" href="${up}${x.path}"><small>${l}</small>${esc(x.title)}</a>` : '<span></span>';
    page(t.path, `${t.title}, ${a.name}: ${SITE.name}`, `<header class="band tone"><div class="wrap"><p class="crumb"><a href="../">${esc(a.name)}</a></p><h1>${esc(t.title)}</h1><p class="lead">${esc(t.album)}${/\d{4}$/.test(t.album) ? '' : `, ${t.year}`}</p><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div></header>
<div class="wrap">${t.note ? `<p class="intro">${esc(t.note)}</p>` : ''}
<div class="bar">${t.parts.length > 1 ? `<div class="pick" role="group" aria-label="Part of the song">${voices.map(v => `<div><span>${esc(v.name)}</span>${t.parts.map((p, n) => p.voice === v ? `<button type="button" data-part="part-${n + 1}" aria-pressed="${n === 0}">${esc(p.name)}</button>` : '').join('')}</div>`).join('')}</div>` : '<span></span>'}${UNITS}</div>
${t.parts.map((p, n) => part(p, n + 1)).join('\n')}
${LEGEND}
<section class="srcs"><h2>Sources</h2><ul>${t.sources.map(s => `<li><a href="${esc(SOURCES[s].url)}">${esc(SOURCES[s].name)}</a></li>`).join('')}</ul></section>
<nav class="near" aria-label="More tones">${near(a.tones[i - 1], 'Previous', 'prev')}${near(a.tones[i + 1], 'Next', 'next')}</nav></div>`, {here: a.id, artist: a, about: `${t.title}, ${a.name}: ${[...t.gear, ...t.amped].map(g => GEAR[g].name).join(', ')}. Knob positions and sources.`});
  });
}

/** Gear: every pedal and amp, with all its settings and where it is used. */
const SETTINGS = ARTISTS.flatMap(a => Object.values(a.settings));
const usedIn = id => TONES.filter(t => t.gear.includes(id) || t.amped.includes(id));
const shown = Object.keys(GEAR).filter(id => usedIn(id).length || SETTINGS.some(s => s.gear === id));
page('gear/', `Gear: ${SITE.name}`, `<div class="wrap"><header class="plain"><h1>Gear</h1><p class="lead">${shown.length} pedals, amps and rack units. Open one to see each way it was set.</p></header>
${KINDS.map(k => [k, shown.filter(id => GEAR[id].kind === k.id)]).filter(([, l]) => l.length).map(([k, l]) => `<section class="kind"><h2>${k.name}</h2><ul class="shelf">${l.map(id => { const n = SETTINGS.filter(s => s.gear === id).length, u = usedIn(id).length; return `<li><a href="${id}/" style="--c:${GEAR[id].color};--i:${GEAR[id].ink}"><span class="maker">${esc(GEAR[id].maker)}</span><span class="model">${esc(GEAR[id].name)}</span><small>${[n && `${n} setting${n > 1 ? 's' : ''}`, u && `${u} tone${u > 1 ? 's' : ''}`].filter(Boolean).join(', ')}</small></a></li>`; }).join('')}</ul></section>`).join('')}</div>`, {here: 'gear', about: `Settings for ${shown.length} pedals and amps.`});
for (const id of shown){
  const g = GEAR[id], sets = SETTINGS.filter(s => s.gear === id).sort((x, y) => x.artist.order - y.artist.order || (x.year || 9999) - (y.year || 9999)), used = usedIn(id);
  page(`gear/${id}/`, `${g.maker} ${g.name}: ${SITE.name}`, `<div class="wrap"><header class="plain"><p class="crumb"><a href="../">Gear</a></p><h1>${esc(g.name)}</h1><p class="lead">${esc(g.maker)}.${g.about ? ` ${esc(g.about)}` : ''}</p></header>
${sets.length ? `${g.knobs ? `<div class="bar"><span></span>${UNITS}</div>` : ''}<div class="${g.kind === 'amp' ? 'amps' : 'sets'}">${sets.map(s => `<div><p class="when"><b>${s.year || ''}</b> ${esc(s.artist.name)}: ${esc(s.title)}</p>${unit({gear: id, setting: s}, '../../', false)}${s.note ? `<p class="aside">${esc(s.note)}</p>` : ''}</div>`).join('')}</div>${LEGEND}` : '<p class="intro">No source found so far gives its settings.</p>'}
${used.length ? `<section class="era"><header><h2>Used in</h2></header><ul class="rows">${used.map(t => row(t, '../../', true)).join('')}</ul></section>` : ''}</div>`, {here: 'gear', about: `${g.maker} ${g.name}: settings and the tones that use it.`});
}

page('sources/', `Sources: ${SITE.name}`, `<div class="wrap"><header class="plain"><h1>Sources</h1><p class="lead">These people did the hard work of finding out. Their pages have the photos, the sound clips and much more detail.</p></header>
<ul class="list">${Object.entries(SOURCES).map(([id, s]) => { const l = TONES.filter(t => t.sources.includes(id)).length, n = SETTINGS.filter(x => x.source === id).length; return `<li id="${id}"><a href="${esc(s.url)}">${esc(s.name)}</a><span>${[n && `${n} setting${n > 1 ? 's' : ''}`, l && `${l} tone${l > 1 ? 's' : ''}`].filter(Boolean).join(', ')}</span></li>`; }).join('')}</ul></div>`);

put('style.css', txt('site/style.css'));
put('site.js', txt('site/site.js'));
for (const f of ['archivo', 'newsreader']) put(`fonts/${f}.woff2`, read(join(TOP, `site/fonts/${f}.woff2`)));
put('icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="18" r="13" fill="#17181a"/><path d="M16 18l6-9" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><rect x="20" y="0" width="8" height="8" rx="1" fill="${ARTISTS[0].color}" transform="rotate(34 24 4)"/></svg>`);

/** Every link inside the site must lead to a file. */
for (const [name, data] of files) if (name.endsWith('.html')) for (const [, u] of data.toString().matchAll(/(?:href|src)="([^"#]+)[^"]*"/g)){
  if (/^(https?:|data:)/.test(u)) continue;
  const p = new URL(u, 'http://x/' + name).pathname.slice(1), t = p === '' || p.endsWith('/') ? p + 'index.html' : p;
  if (!files.has(t)) fail(`${name} links to ${u}, which does not exist`);
}
if (!/^[a-z0-9-]+$/.test(SITE.slug)) fail('site/site.json: the slug can only have small letters, numbers and hyphens');
rmSync(OUT, {recursive: true, force: true});
for (const [n, d] of files){ const f = join(OUT, SITE.slug, n); mkdirSync(dirname(f), {recursive: true}); writeFileSync(f, d); }
console.log(`${files.size} files, ${ARTISTS.length} artists, ${TONES.length} tones, ${SETTINGS.length} settings, in _site/${SITE.slug}/`);
