{
const $ = s => document.querySelector(s);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v; /* only for fixed icon strings below */
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(String(c))); }
  return e;
}
const I = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 4l9 5-9 5-9-5z"/><path d="M3 14l9 5 9-5"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M7 17L17 7M9 7h8v8"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  trend: '<svg viewBox="0 0 24 24" fill="none" stroke="#141414" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l6-6 4 4 8-8M15 7h6v6"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z"/></svg>'
};
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayLabel = s => { if (!s) return 'Someday'; if (s === today()) return 'Today'; if (s === addDays(1)) return 'Tomorrow'; return parse(s).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }); };
const firstLine = t => (t || '').split('\n')[0].trim() || 'Untitled';
const kb = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';

const S = { items: [], events: [], tab: 'today', kind: 'task', expanded: null, note: null, busy: {}, status: 'loading', range: 'day', lastPct: 0, anim: true, calOk: null };
const LS = {
  get(k, d) { try { const v = localStorage.getItem('timmy.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('timmy.' + k, JSON.stringify(v)); } catch (e) {} }
};
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/* server calls */
async function api(method, url, body) {
  const r = await fetch(url, { method, credentials: 'same-origin', headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) { showLogin(); throw { code: 'login' }; }
  let j = {}; try { j = await r.json(); } catch (e) {}
  if (!r.ok) throw { code: r.status, message: j.error || 'Request failed' };
  return j;
}

/* outbox: every change is saved on this device first, then sent; survives no-signal moments */
let outbox = LS.get('outbox', []), flushing = null;
function send(op) { outbox.push(op); LS.set('outbox', outbox); LS.set('items', S.items); return flushOut(); }
function flushOut() {
  if (flushing) return flushing;
  flushing = (async () => {
    while (outbox.length) {
      const op = outbox[0];
      try { await api(op.m, op.u, op.b); }
      catch (e) {
        if (e.code === 'login' || !(typeof e.code === 'number') || e.code >= 500 || e.code === 429) { setSync(); break; } // offline or server trouble: retry later
        /* a 4xx other than login means the op can never succeed: drop it */
      }
      outbox.shift(); LS.set('outbox', outbox);
    }
    flushing = null; setSync();
  })();
  return flushing;
}
function setSync() { const s = document.querySelector('.sync'); if (s) s.textContent = outbox.length ? outbox.length + ' change' + (outbox.length > 1 ? 's' : '') + ' waiting to sync' : ''; }

const patch = (id, data) => { LS.set('items', S.items); return send({ m: 'PATCH', u: '/api/items?id=' + encodeURIComponent(id), b: data }); };
function add(kind, text, extra) {
  const id = uuid();
  const body = Object.assign({ kind, text, done: false, due: kind === 'task' ? today() : null, createdAt: Date.now() }, extra || {});
  S.items.push(Object.assign({ id }, body)); render();
  send({ m: 'POST', u: '/api/items', b: Object.assign({ id }, body) });
  return id;
}
function remove(it) {
  const { id, ...body } = it;
  S.items = S.items.filter(x => x.id !== id); render();
  send({ m: 'DELETE', u: '/api/items?id=' + encodeURIComponent(id) });
  toast('Deleted', () => { S.items.push(it); render(); send({ m: 'POST', u: '/api/items', b: it }); });
}
async function load() {
  await flushOut();
  if (outbox.length) return; // still offline: keep what this device has
  if (document.activeElement && document.activeElement.id === 'ed') return;
  try {
    const { items } = await api('GET', '/api/items');
    S.items = items; S.status = 'ok'; S.errMsg = ''; LS.set('items', items); render();
  } catch (e) { if (e.code !== 'login') { S.status = S.items.length ? 'stale' : 'err'; S.errMsg = typeof e.code === 'number' ? e.message : ''; render(); } }
}
async function loadConfig() {
  try { const c = await api('GET', '/api/config'); S.aiOn = c.ai; LS.set('aiOn', c.ai); render(); } catch (e) {}
}
async function loadCal() {
  try {
    const { events } = await api('GET', '/api/calendar?from=' + today() + '&to=' + addDays(6));
    S.events = events; S.calOk = true; LS.set('events', events);
  } catch (e) { S.calOk = e.code === 501 ? false : (S.events.length ? true : 'err'); }
  render();
}

let tt;
function toast(msg, undo) {
  const t = $('#toast'); t.replaceChildren(h('span', null, msg)); if (undo) t.append(h('button', { type: 'button', onclick: () => { undo(); t.hidden = true; } }, 'Undo'));
  t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, undo ? 5000 : 2600);
}


/* derived numbers */
function stats() {
  const t = today(), wk = addDays(-6);
  const tasks = S.items.filter(i => i.kind === 'task');
  const dueNow = tasks.filter(i => (!i.done && i.due && i.due <= t) || (i.done && i.doneOn === t));
  const week = tasks.filter(i => (i.due && i.due >= wk && i.due <= t) || (i.done && i.doneOn >= wk) || (!i.done && i.due && i.due < wk));
  return { t, tasks, dueNow, open: dueNow.filter(i => !i.done), late: tasks.filter(i => !i.done && i.due && i.due < t), week, weekDone: week.filter(i => i.done) };
}
function renderChrome() {
  const hr = new Date().getHours();
  $('#greet').textContent = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const st = stats();
  const c = { today: st.open.length, ideas: S.items.filter(i => i.kind === 'idea').length, notes: 0, files: 0 };
  document.querySelectorAll('#tabs button').forEach(b => { b.setAttribute('aria-selected', b.dataset.t === S.tab); b.querySelector('i').textContent = c[b.dataset.t] || ''; b.querySelector('i').hidden = !c[b.dataset.t]; });
}
function banner() {
  const m = { stale: "Can't reach the server. Showing what's saved on this device.", err: "Can't reach the server yet. Check your connection." }[S.status];
  return m ? h('div', { class: 'banner' }, m, S.errMsg ? h('div', { style: 'font-size:13px;opacity:.7;margin-top:4px' }, 'Server says: ' + S.errMsg) : null) : null;
}
const rb = (cls, icon, label, fn) => h('button', { type: 'button', class: 'rb ' + cls, 'aria-label': label, html: I[icon], onclick: fn });

/* Today */
function hero(st) {
  const d = new Date(), n = st.open.length;
  const words = n === 0 ? (st.dueNow.length ? ['All done', ' for today'] : ['Nothing', ' due today']) : ['You have ' + n, (n === 1 ? ' task' : ' tasks') + ' for today'];
  const big = h('p', { class: 'big' }, h('b', null, words[0]), words[1]);
  if (st.late.length) big.append(' ', h('span', { class: 'tag' }, st.late.length + ' overdue'));
  const cnt = k => S.items.filter(i => i.kind === k).length;
  return h('div', { class: 'card c-peri in' },
    h('div', { class: 'toprow' },
      h('div', { class: 'dchip', html: I.cal + '<span></span>' }),
      h('div', { class: 'btns' }, rb('w', 'layers', 'Open ideas', () => go('ideas')), rb('d', 'plus', 'Add a task', () => { setKind('task'); $('#txt').focus(); }))),
    h('p', { class: 'lbl' }, 'Current tasks'), big,
    h('div', { class: 'hash' },
      h('button', { type: 'button', onclick: () => go('ideas') }, '#ideas ' + cnt('idea')),
      h('button', { type: 'button', onclick: () => go('notes') }, '#notes ' + cnt('note')),
      h('button', { type: 'button', onclick: () => go('files') }, '#files ' + cnt('file'))));
}
function progress(st) {
  const day = S.range === 'day';
  const tot = day ? st.dueNow.length : st.week.length, done = day ? st.dueNow.length - st.open.length : st.weekDone.length;
  const pct = tot ? Math.round(done / tot * 100) : 0;
  const say = !tot ? 'Add a task to start' : pct === 100 ? 'Everything ticked off' : pct >= 60 ? 'You are doing great' : pct >= 25 ? 'Keep it moving' : 'Fresh start';
  const num = h('div', { class: 'pct' }, S.lastPct + '%');
  const fill = h('i', { style: 'width:' + S.lastPct + '%' });
  const card = h('div', { class: 'card c-sun prog in', style: 'animation-delay:.05s' },
    h('div', { class: 'ic', html: I.trend }),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Range' },
      h('button', { type: 'button', 'aria-pressed': day, onclick: () => { S.range = 'day'; render(); } }, 'Today'),
      h('button', { type: 'button', 'aria-pressed': !day, onclick: () => { S.range = 'week'; render(); } }, 'This week')),
    h('div', null, h('p', { class: 'lbl', style: 'margin-top:14px' }, done + ' of ' + tot + ' done'), h('div', { class: 'say' }, say)), num,
    h('div', { class: 'bar' }, fill));
  countTo(num, fill, pct);
  return card;
}
function countTo(num, fill, to) {
  const from = S.lastPct; S.lastPct = to;
  requestAnimationFrame(() => { fill.style.width = to + '%'; });
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { num.textContent = to + '%'; return; }
  const t0 = performance.now();
  const step = now => { const k = Math.min(1, (now - t0) / 600); num.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)) + '%'; if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function taskCard(it) {
  const t = today(), open = S.expanded === it.id;
  const notes = S.items.filter(n => n.kind === 'note' && (n.links || []).includes(it.id));
  const dayEl = it.due ? h('div', { class: 'day' + (!it.done && it.due < t ? ' late' : '') }, h('b', null, parse(it.due).getDate()), h('small', null, parse(it.due).toLocaleDateString(undefined, { weekday: 'short' })))
    : h('div', { class: 'day none' }, h('small', null, 'Any'), h('small', null, 'day'));
  const sub = it.done ? 'Done' : (it.due && it.due !== t ? dayLabel(it.due) : (it.due ? 'Today' : 'No date'));
  const chk = rb('o chk', 'check', it.done ? 'Mark not done' : 'Mark done', () => { chk.classList.add('pop'); setTimeout(() => toggle(it), 180); });
  const tin = h('div', { class: 'tin' }, dayEl,
    h('button', { type: 'button', class: 'tx', onclick: e => { if (tin.dataset.moved) return; S.expanded = open ? null : it.id; render(); } },
      h('b', null, it.text), h('small', null, sub),
      notes.map(n => h('span', { class: 'chipn', role: 'link', onclick: e => { e.stopPropagation(); openNote(n.id); } }, 'Note: ' + firstLine(n.text).slice(0, 26)))),
    chk);
  const wrap = h('div', { class: 'task' + (it.done ? ' done' : '') }, h('div', { class: 'swipe r' }, it.done ? 'Undo' : 'Done'), h('div', { class: 'swipe l' }, 'Delete'), tin);
  swipe(tin, wrap, () => toggle(it), () => remove(it));
  if (open) {
    const box = h('div', { style: 'background:var(--card);position:relative' }, h('div', { class: 'acts' },
      h('input', { type: 'date', value: it.due || '', 'aria-label': 'Due date', onchange: e => { it.due = e.target.value || null; patch(it.id, { due: it.due }); render(); } }),
      h('button', { type: 'button', class: 'pill', onclick: () => setDue(it, addDays(1)) }, 'Tomorrow'),
      h('button', { type: 'button', class: 'pill', onclick: () => setDue(it, null) }, 'Someday'),
      h('button', { type: 'button', class: 'pill', onclick: () => { it.kind = 'idea'; patch(it.id, { kind: 'idea' }); S.expanded = null; render(); } }, 'Move to ideas'),
      h('button', { type: 'button', class: 'pill x', onclick: () => remove(it) }, 'Delete')));
    wrap.append(box);
  }
  return wrap;
}
function swipe(el, wrap, right, left) {
  let x0 = null, y0 = 0, dx = 0, on = false;
  el.addEventListener('pointerdown', e => { if (e.target.closest('.chk,input')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; on = false; delete el.dataset.moved; });
  el.addEventListener('pointermove', e => {
    if (x0 == null) return; dx = e.clientX - x0;
    if (!on && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(e.clientY - y0)) { on = true; el.classList.add('drag'); try { el.setPointerCapture(e.pointerId); } catch (_) {} }
    if (on) { el.style.transform = 'translateX(' + dx + 'px)'; wrap.querySelector('.swipe.r').style.opacity = dx > 0 ? 1 : 0; wrap.querySelector('.swipe.l').style.opacity = dx < 0 ? 1 : 0; }
  });
  const end = () => {
    if (x0 == null) return; x0 = null; el.classList.remove('drag');
    if (!on) return; el.dataset.moved = '1'; setTimeout(() => delete el.dataset.moved, 50);
    if (dx > 90) { el.style.transform = 'translateX(110%)'; setTimeout(right, 200); }
    else if (dx < -90) { el.style.transform = 'translateX(-110%)'; setTimeout(left, 200); }
    else el.style.transform = '';
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
function setDue(it, d) { it.due = d; patch(it.id, { due: d }); S.expanded = null; render(); toast('Moved to ' + dayLabel(d).toLowerCase()); }
function toggle(it) { it.done = !it.done; it.doneOn = it.done ? today() : null; patch(it.id, { done: it.done, doneOn: it.doneOn }); render(); }
function viewToday() {
  const st = stats(), t = st.t;
  const tasks = st.tasks.slice().sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const groups = [
    ['Overdue', tasks.filter(i => !i.done && i.due && i.due < t), 'over'],
    ['Today', tasks.filter(i => !i.done && i.due === t)],
    ['Coming up', tasks.filter(i => !i.done && i.due && i.due > t).sort((a, b) => a.due < b.due ? -1 : 1)],
    ['Someday', tasks.filter(i => !i.done && !i.due)],
    ['Done today', tasks.filter(i => i.done && i.doneOn === t)]
  ];
  const out = [hero(st), progress(st)];
  const cc = calCard(); if (cc) out.push(cc);
  if (!groups.some(g => g[1].length) && S.status !== 'loading') out.push(h('div', { class: 'card empty' }, h('b', null, 'A clear day.'), h('p', null, 'Type in the bar below and press Enter. Swipe a task right to finish it, left to delete it, or tap it to move it.')));
  for (const [name, list, cls] of groups) if (list.length) out.push(h('h2', { class: cls || '' }, name, h('span', null, list.length)), list.map(taskCard));
  const latest = S.items.filter(i => i.kind === 'note').sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))[0];
  if (latest) out.push(h('div', { class: 'card c-mint feed', style: 'margin-top:8px', onclick: () => openNote(latest.id) },
    h('div', null, h('p', { class: 'lbl' }, 'Latest note'), h('div', { class: 'say' }, firstLine(latest.text))), rb('d', 'arrow', 'Open note', null)));
  out.push(h('div', { class: 'cal sync' }));
  return out;
}


function evRow(ev) {
  const now = Date.now(), s = new Date(ev.start), e = new Date(ev.end);
  const t = ev.allDay ? 'All day' : s.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const dot = h('i'); dot.style.background = /^#[0-9a-f]{3,8}$/i.test(ev.color || '') ? ev.color : 'var(--peri)';
  return h('div', { class: 'ev' + (!ev.allDay && e.getTime() < now ? ' past' : '') }, h('time', null, t),
    h('div', null, h('b', null, dot, ev.title), (ev.location || ev.calendar) ? h('small', null, [ev.location, ev.calendar].filter(Boolean).join(' · ')) : null));
}
function calCard() {
  if (S.calOk === false) return h('div', { class: 'cal' }, 'Calendar not set up yet. See step 4 in SETUP.md.');
  if (S.calOk == null && !S.events.length) return null;
  const t = today(), tm = addDays(1);
  const td = S.events.filter(e => e.day === t), tmw = S.events.filter(e => e.day === tm);
  const next = S.events.filter(e => e.day > tm).slice(0, 3);
  const card = h('div', { class: 'card calc in' }, h('p', { class: 'lbl' }, 'Calendar'),
    h('div', { class: 'say', style: 'margin-bottom:8px' }, td.length ? td.length + (td.length > 1 ? ' events' : ' event') + ' today' : 'No events today'));
  td.forEach(e => card.append(evRow(e)));
  if (tmw.length) { card.append(h('h3', null, 'Tomorrow')); tmw.forEach(e => card.append(evRow(e))); }
  else if (next.length) { card.append(h('h3', null, 'Next up')); next.forEach(e => { const r = evRow(e); r.querySelector('time').textContent = parse(e.day).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }); card.append(r); }); }
  if (S.calOk === 'err') card.append(h('p', { class: 'lbl', style: 'margin-top:8px' }, 'Calendar may be out of date.'));
  return card;
}

/* Ideas */
function viewIdeas() {
  const list = S.items.filter(i => i.kind === 'idea').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const head = h('div', { class: 'card c-peri' }, h('p', { class: 'lbl' }, 'Ideas'), h('p', { class: 'big' }, h('b', null, list.length + (list.length === 1 ? ' idea' : ' ideas')), ' waiting'));
  if (!list.length) return [head, h('div', { class: 'card empty' }, h('b', null, 'No loose ideas.'), h('p', null, 'Choose Idea in the bar below for anything that is not a to-do yet.'))];
  return [head, list.map((it, k) => h('div', { class: 'card idea in', style: 'animation-delay:' + Math.min(k, 8) * .03 + 's' },
    h('p', { class: 'lbl' }, new Date(it.createdAt || Date.now()).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })),
    h('p', { class: 'txt' }, it.text),
    h('div', { class: 'btns', style: 'flex-wrap:wrap' },
      h('button', { type: 'button', class: 'pill', onclick: () => { it.kind = 'task'; it.due = today(); patch(it.id, { kind: 'task', due: it.due }); render(); toast('Added to today'); } }, 'Do today'),
      h('button', { type: 'button', class: 'pill', onclick: () => { it.kind = 'note'; patch(it.id, { kind: 'note' }); openNote(it.id); } }, 'Expand into note'),
      h('button', { type: 'button', class: 'pill x', onclick: () => remove(it) }, 'Delete'))))];
}

/* Notes */
function openNote(id) { S.anim = true; S.tab = 'notes'; S.note = id; render(); $('#main').scrollTop = 0; }
function viewNotes() {
  if (S.note) { const n = S.items.find(i => i.id === S.note); if (n) return noteEditor(n); S.note = null; }
  const list = S.items.filter(i => i.kind === 'note').sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  const head = h('div', { class: 'card c-mint' }, h('div', { class: 'toprow', style: 'margin-bottom:14px' }, h('p', { class: 'lbl', style: 'margin:0' }, 'Notes'), rb('d', 'plus', 'New note', () => { const id = add('note', ''); if (id) { openNote(id); setTimeout(() => { const e = $('#ed'); if (e) e.focus(); }, 50); } })),
    h('p', { class: 'big' }, h('b', null, 'Write it down,'), S.aiOn ? ' Claude links it to your day' : ' keep it with your day'));
  if (!list.length) return [head, h('div', { class: 'card empty' }, h('b', null, 'No notes yet.'), h('p', null, S.aiOn ? 'Open a note and tap Summarize to get a short summary and see which tasks it fits.' : 'Write longer thoughts here. They stay linked to your tasks.'))];
  return [head, list.map((n, k) => h('button', { type: 'button', class: 'note in', style: 'animation-delay:' + Math.min(k, 8) * .03 + 's', onclick: () => openNote(n.id) },
    h('div', { class: 't' }, firstLine(n.text)),
    h('div', { class: 's' }, (n.ai && n.ai.summary) || (n.text || '').split('\n').slice(1).join(' ').trim() || 'Empty note'),
    (n.ai || (n.links || []).length) ? h('div', { class: 'badges' }, n.ai ? h('span', { class: 'badge' }, 'Summarized') : null, (n.links || []).length ? h('span', { class: 'badge m' }, n.links.length + ' linked task' + (n.links.length > 1 ? 's' : '')) : null) : null))];
}
let saveT;
function noteEditor(n) {
  const ta = h('textarea', { class: 'ed', id: 'ed', placeholder: 'First line is the title…' });
  ta.value = n.text || '';
  ta.addEventListener('input', () => { n.text = ta.value; clearTimeout(saveT); saveT = setTimeout(() => patch(n.id, { text: n.text, updatedAt: Date.now() }), 700); });
  const busy = S.busy[n.id];
  const out = [
    h('div', { class: 'toprow', style: 'margin:2px 0 0' }, rb('w', 'back', 'All notes', () => { flush(n); S.note = null; render(); }),
      h('div', { class: 'btns' },
        S.aiOn ? h('button', { type: 'button', class: 'pill k', disabled: busy || null, onclick: () => analyse(n) }, busy ? 'Thinking…' : (n.ai ? 'Refresh summary' : 'Summarize and match')) : null,
        h('button', { type: 'button', class: 'pill x', style: 'background:var(--card)', onclick: () => { S.note = null; remove(n); } }, 'Delete'))),
    h('div', { class: 'card' }, ta)];
  if (n.ai) out.push(aiPanel(n));
  return out;
}
function flush(n) { clearTimeout(saveT); if (n && document.getElementById('ed')) patch(n.id, { text: n.text, updatedAt: Date.now() }); }
function aiPanel(n) {
  const a = n.ai, tasks = S.items.filter(i => i.kind === 'task');
  const p = h('div', { class: 'card c-peri ai in' }, h('p', { class: 'lbl' }, 'Summary'), h('p', null, a.summary || ''));
  if ((a.points || []).length) p.append(h('ul', null, a.points.map(x => h('li', null, x))));
  const matches = (a.matches || []).filter(m => tasks.find(t => t.id === m.taskId));
  if (matches.length) {
    p.append(h('h3', null, 'Fits these tasks'));
    matches.forEach(m => {
      const t = tasks.find(x => x.id === m.taskId), linked = (n.links || []).includes(t.id);
      p.append(h('div', { class: 'match' }, h('span', null, t.text, h('small', null, m.why || '')),
        h('button', { type: 'button', class: 'pill', onclick: () => { n.links = linked ? n.links.filter(x => x !== t.id) : [...(n.links || []), t.id]; patch(n.id, { links: n.links }); render(); } }, linked ? 'Linked ✓' : 'Link')));
    });
  }
  const nt = (a.newTasks || []).filter(x => !tasks.some(t => t.text === x));
  if (nt.length) {
    p.append(h('h3', null, 'Suggested new tasks'));
    nt.forEach(x => p.append(h('div', { class: 'match' }, h('span', null, x),
      h('button', { type: 'button', class: 'pill', onclick: () => { const id = add('task', x); if (id) { n.links = [...(n.links || []), id]; patch(n.id, { links: n.links }); } toast('Added to today'); } }, 'Add for today'))));
  }
  if (!matches.length && !nt.length) p.append(h('p', { style: 'opacity:.7;font-size:14px;margin:0' }, 'No clear match with your open tasks.'));
  return p;
}
async function analyse(n) {
  if (S.busy[n.id]) return;
  flush(n);
  if (!(n.text || '').trim()) { toast('Write something first.'); return; }
  const tasks = S.items.filter(i => i.kind === 'task' && !i.done).slice(0, 80).map(t => ({ id: t.id, text: t.text, due: t.due }));
  S.busy[n.id] = true; render();
  try {
    const r = await api('POST', '/api/ai', { text: n.text, tasks, today: today() });
    n.ai = Object.assign(r, { at: Date.now() }); patch(n.id, { ai: n.ai });
  } catch (e) { if (e.code !== 'login') toast(e.message || "Couldn't summarize this time. Try again."); }
  S.busy[n.id] = false; render();
}

/* Files */
const MAX = 50 * 1024 * 1024;
async function upload(files) {
  for (const f of files) {
    if (f.size > MAX) { toast(f.name + ' is over 50 MB.'); continue; }
    toast('Uploading ' + f.name + '…');
    try {
      const { path, signedUrl } = await api('POST', '/api/upload', { name: f.name });
      const r = await fetch(signedUrl, { method: 'PUT', headers: { 'content-type': f.type || 'application/octet-stream', 'x-upsert': 'false', 'cache-control': 'max-age=3600' }, body: f });
      if (!r.ok) throw { message: 'Upload failed for ' + f.name };
      add('file', f.name, { path, mime: f.type || '', size: f.size, due: null });
      toast('Saved ' + f.name);
    } catch (e) { if (e.code !== 'login') toast(e.message || 'Upload failed for ' + f.name + '. Check your connection.'); }
  }
}
const fileUrl = (it, dl) => '/api/file?path=' + encodeURIComponent(it.path) + (dl ? '&download=' + encodeURIComponent(it.text) : '');
async function delFile(it) {
  S.items = S.items.filter(x => x.id !== it.id); render();
  send({ m: 'DELETE', u: '/api/items?id=' + encodeURIComponent(it.id) });
  send({ m: 'DELETE', u: fileUrl(it) });
  toast('File deleted');
}
function viewFiles() {
  const list = S.items.filter(i => i.kind === 'file').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const dz = h('div', { class: 'drop' }, h('p', { class: 'big', style: 'font-size:24px;margin-bottom:10px' }, h('b', null, 'Drop files here'), ' to grab them on your phone'),
    h('button', { type: 'button', class: 'pill k', onclick: () => $('#fileIn').click() }, 'Choose files'),
    h('p', { class: 'lbl', style: 'margin-top:10px' }, 'Any file type, up to 50 MB each'));
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('on'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('on'));
  dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('on'); upload([...e.dataTransfer.files]); });
  const out = [h('div', { class: 'card c-mint' }, dz)];
  if (!list.length) { out.push(h('div', { class: 'card empty' }, h('b', null, 'Nothing to pass along.'), h('p', null, 'Upload from your computer, then open Timmy on your iPhone to grab it.'))); return out; }
  out.push(h('div', { class: 'files' }, list.map((it, k) => {
    const img = /^image\//.test(it.mime || '');
    const ext = (it.text.split('.').pop() || 'file').toUpperCase().slice(0, 4);
    return h('div', { class: 'file in', style: 'animation-delay:' + Math.min(k, 8) * .03 + 's' },
      h('div', { class: 'thumb' }, img ? h('img', { src: fileUrl(it), alt: '', loading: 'lazy', onerror: e => e.target.replaceWith(ext) }) : ext),
      h('div', { class: 'nm' }, it.text), h('div', { class: 'sz' }, kb(it.size || 0) + ' · ' + dayLabel(ymd(new Date(it.createdAt || Date.now())))),
      h('div', { class: 'fa' }, h('a', { class: 'pill', href: fileUrl(it), target: '_blank', rel: 'noopener' }, 'Open'),
        h('a', { class: 'pill', href: fileUrl(it, true) }, 'Save'),
        h('button', { type: 'button', class: 'pill x', onclick: () => delFile(it) }, 'Delete')));
  })));
  return out;
}

/* render */
function render() {
  renderChrome();
  const a = document.activeElement;
  if (a && a.id === 'ed' && S.tab === 'notes' && S.note) return;
  const views = { today: viewToday, ideas: viewIdeas, notes: viewNotes, files: viewFiles };
  const v = $('#view');
  v.replaceChildren(...[banner(), views[S.tab]()].flat(2).filter(Boolean));
  if (!S.anim) v.querySelectorAll('.in').forEach(e => e.classList.remove('in'));
  S.anim = false;
  const dc = document.querySelector('.dchip span');
  if (dc) { const d = new Date(); dc.textContent = d.getDate() + ' ' + d.toLocaleDateString(undefined, { weekday: 'short' }); }
}
function go(t) { S.anim = true; const cur = S.items.find(i => i.id === S.note); flush(cur); S.tab = t; S.note = null; S.expanded = null; LS.set('tab', t); render(); $('#main').scrollTop = 0; }
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => go(b.dataset.t));

/* capture */
const txt = $('#txt');
function setKind(k) { S.kind = k; document.querySelectorAll('.kinds button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); }
document.querySelectorAll('.kinds button').forEach(b => b.onclick = () => { setKind(b.dataset.k); txt.focus(); });
const grow = () => { txt.style.height = 'auto'; txt.style.height = Math.min(txt.scrollHeight, window.innerHeight * .34) + 'px'; };
txt.addEventListener('input', grow);
txt.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#dock').requestSubmit(); } });
$('#dock').addEventListener('submit', e => {
  e.preventDefault();
  let t = txt.value.trim(), k = S.kind;
  const m = t.match(/^(task|idea|note)\s*:\s*/i);
  if (m) { k = m[1].toLowerCase(); t = t.slice(m[0].length).trim(); }
  if (!t) { txt.focus(); return; }
  add(k, t);
  txt.value = ''; grow();
  const dest = { task: 'today', idea: 'ideas', note: 'notes' }[k];
  if (S.tab !== dest) toast(k === 'task' ? 'Added to today' : k === 'idea' ? 'Saved to ideas' : 'Saved to notes');
  txt.focus();
});
$('#att').onclick = () => $('#fileIn').click();
$('#fileIn').onchange = e => { upload([...e.target.files]); e.target.value = ''; };


/* login */
function showLogin() { $('#login').hidden = false; setTimeout(() => $('#pw').focus(), 50); }
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('#pwErr').textContent = '';
  try {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $('#pw').value }) });
    if (!r.ok) { $('#pwErr').textContent = r.status === 401 ? 'Wrong password.' : 'Server problem. Check the setup.'; return; }
    $('#login').hidden = true; $('#pw').value = '';
    load(); loadCal(); loadConfig();
  } catch (err) { $('#pwErr').textContent = 'No connection.'; }
});

/* boot */
{ const t = LS.get('tab', null); if (['today', 'ideas', 'notes', 'files'].includes(t)) S.tab = t; }
S.items = LS.get('items', []); S.events = LS.get('events', []); S.aiOn = LS.get('aiOn', false);
if (S.items.length) S.status = 'ok';
render(); setSync();
load(); loadCal(); loadConfig();
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { load(); loadCal(); } });
window.addEventListener('online', () => load());
setInterval(() => { if (document.visibilityState === 'visible') load(); }, 60000);
setInterval(() => { if (document.visibilityState === 'visible') loadCal(); }, 10 * 60000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
