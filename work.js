/* NexCRM sales workspace: My day, lead page with timeline, activities, automation rules.
   Loaded after the main app script. Uses the app's own globals (SUPABASE_URL, HEADERS, leads, currentOrg, currentUser, nav, showToast). */
(function () {
'use strict';

const S = {
  ready: true, open: [], touched: new Set(), team: [], teamOrg: undefined, scope: 'mine',
  leadId: null, back: 'leads', tab: 'note', timeline: [], calls: [], enroll: [],
  rules: [], rulesOrg: undefined, draft: null, add: null, navigated: false, usageOrg: undefined,
};
const W = window.NXW = {};

// ── Small helpers ───────────────────────────────────────────────────────────
const ar = () => typeof currentLang !== 'undefined' && currentLang === 'ar';
const L = (en, a) => (ar() ? a : en);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (id) => document.getElementById(id);
const org = () => (typeof currentOrg !== 'undefined' && currentOrg ? currentOrg.id : null);
const uid = () => (typeof currentUser !== 'undefined' && currentUser ? currentUser.id : null);
const uname = () => {
  if (typeof currentUser === 'undefined' || !currentUser) return '';
  return (currentUser.user_metadata && currentUser.user_metadata.full_name) || currentUser.email || '';
};
const allLeadsList = () => (typeof leads !== 'undefined' && Array.isArray(leads) ? leads : []);
const leadBy = (id) => allLeadsList().find((l) => Number(l.id) === Number(id)) || null;
const toast = (m) => { try { showToast(m); } catch (_) {} };
const loc = () => (ar() ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB');
const phoneOf = (l) => { try { return nxPhoneOf(l); } catch (_) { return (l && l.phone) || ''; } };
const waLink = (l) => { const p = phoneOf(l); if (!p) return ''; try { return 'https://wa.me/' + waNumber(p); } catch (_) { return 'https://wa.me/' + p.replace(/\D/g, ''); } };
const statusLabel = (s) => { if (!s) return ''; try { return ar() ? nxStatusAr(s) : s; } catch (_) { return s; } };
const STATUSES = ['New', 'In Progress', 'Qualified', 'Converted', 'Unqualified'];

const svg = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const IC = {
  task: svg('<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>'),
  call: svg('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>'),
  meeting: svg('<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
  whatsapp: svg('<path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.7A8.4 8.4 0 1 1 21 11.5z"/>'),
  email: svg('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 7l-10 6L2 7"/>'),
  note: svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'),
  status: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  system: svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'),
  check: svg('<path d="M20 6L9 17l-5-5"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  back: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  bolt: svg('<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>'),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>'),
  x: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
  warn: svg('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
  grid: svg('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  play: svg('<path d="M6 4l14 8-14 8V4z"/>'),
};
const KIND = {
  task: ['Task', 'مهمة'], call: ['Call', 'اتصال'], meeting: ['Meeting', 'اجتماع'], whatsapp: ['WhatsApp', 'واتساب'],
  email: ['Email', 'بريد إلكتروني'], note: ['Note', 'ملاحظة'], status: ['Stage change', 'تغيير المرحلة'], system: ['Update', 'تحديث'],
};
const kindLabel = (t) => { const k = KIND[t] || KIND.task; return ar() ? k[1] : k[0]; };
const OUTCOME = {
  reached: ['Reached', 'تم التواصل'], no_answer: ['No answer', 'لم يرد'], busy: ['Busy, call later', 'مشغول، اتصل لاحقاً'],
  wrong_number: ['Wrong number', 'رقم خاطئ'], booked: ['Meeting booked', 'تم حجز اجتماع'], replied: ['Replied', 'تم الرد'], sent: ['Sent', 'تم الإرسال'],
};
const outcomeLabel = (o) => { const k = OUTCOME[o]; return k ? (ar() ? k[1] : k[0]) : (o || ''); };

async function api(path, opt) {
  opt = opt || {};
  const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
    method: opt.method || 'GET',
    headers: Object.assign({}, HEADERS, { 'Content-Type': 'application/json' }, opt.headers || {}),
    body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined,
  });
  if (!r.ok) {
    let e = {}; try { e = await r.json(); } catch (_) {}
    const missing = r.status === 404 || e.code === 'PGRST205' || e.code === 'PGRST202' || e.code === '42P01';
    if (missing && /^(activities|automation_rules|automation_log|sequence_enrollments|rpc\/nx_automation_run)\b/.test(path)) S.ready = false;
    const err = new Error(e.message || ('HTTP ' + r.status)); err.status = r.status; err.code = e.code; throw err;
  }
  const txt = await r.text();
  return txt ? JSON.parse(txt) : null;
}
const orgQ = () => (org() ? '&org_id=eq.' + org() : '');
function runRules() { if (!S.ready || !org()) return; api('rpc/nx_automation_run', { method: 'POST', body: { p_org: org() } }).catch(() => {}); }

// ── Dates ───────────────────────────────────────────────────────────────────
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const pad = (n) => String(n).padStart(2, '0');
const dateInput = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const timeInput = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());
const fmtTime = (d) => new Date(d).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit' });
const fmtDate = (d) => new Date(d).toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: new Date(d).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
function fmtDay(d) {
  const diff = Math.round((startOfDay(d) - startOfDay(new Date())) / 864e5);
  if (diff === 0) return L('Today', 'اليوم');
  if (diff === 1) return L('Tomorrow', 'غداً');
  if (diff === -1) return L('Yesterday', 'أمس');
  return new Date(d).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
}
function fmtWhen(d) {
  const diff = Math.round((startOfDay(d) - startOfDay(new Date())) / 864e5);
  if (diff === 0) return fmtTime(d);
  if (diff === 1) return L('Tomorrow', 'غداً') + ' ' + fmtTime(d);
  if (diff === -1) return L('Yesterday', 'أمس') + ' ' + fmtTime(d);
  return fmtDate(d) + ' ' + fmtTime(d);
}

// ── Team ────────────────────────────────────────────────────────────────────
async function loadTeam() {
  if (S.teamOrg === org() && S.team.length) return S.team;
  S.teamOrg = org(); S.team = [];
  try {
    if (!org()) throw 0;
    const m = await api('org_members?select=user_id,role&org_id=eq.' + org());
    const ids = (m || []).map((x) => x.user_id).filter(Boolean);
    if (ids.length) {
      const p = await api('profiles?select=id,full_name,email&id=in.(' + ids.map((i) => '"' + i + '"').join(',') + ')');
      S.team = (p || []).map((x) => ({ id: x.id, name: x.full_name || x.email || '' })).filter((x) => x.name);
    }
  } catch (_) {}
  if (uid() && !S.team.some((t) => t.id === uid())) S.team.unshift({ id: uid(), name: uname() });
  return S.team;
}
const teamOptions = (sel) => S.team.map((t) => '<option value="' + esc(t.id) + '"' + (t.id === sel ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('');
const teamName = (id) => { const t = S.team.find((x) => x.id === id); return t ? t.name : ''; };

// ── Activities ──────────────────────────────────────────────────────────────
async function loadOpen() {
  try {
    S.open = (await api('activities?select=*&done_at=is.null&due_at=not.is.null&order=due_at.asc&limit=600' + orgQ())) || [];
    const t = (await api('activities?select=lead_id&order=created_at.desc&limit=3000' + orgQ())) || [];
    S.touched = new Set(t.map((x) => Number(x.lead_id)));
  } catch (e) { S.open = []; S.touched = new Set(); }
  updateBadge();
}
function mine(a) { return a.assigned_to ? a.assigned_to === uid() : a.created_by === uid(); }
function updateBadge() {
  const el = $('w-nav-today-n'); if (!el) return;
  const end = addDays(startOfDay(new Date()), 1);
  const n = S.open.filter((a) => mine(a) && new Date(a.due_at) < end).length;
  el.textContent = n ? String(n) : '';
}
async function insertActivity(row) {
  const l = row.lead_id ? leadBy(row.lead_id) : null;
  const body = Object.assign({
    org_id: (l && l.org_id) || org(), created_by: uid(), created_name: uname(), source: 'user',
  }, row);
  return api('activities', { method: 'POST', headers: { Prefer: 'return=representation' }, body: body });
}
function actTitle(a) {
  if (a.title) return a.title;
  const l = leadBy(a.lead_id); const n = l ? l.name : '';
  if (a.type === 'call') return L('Call ', 'اتصال بـ ') + n;
  if (a.type === 'whatsapp') return L('WhatsApp ', 'واتساب إلى ') + n;
  if (a.type === 'email') return L('Email ', 'بريد إلى ') + n;
  if (a.type === 'meeting') return L('Meeting with ', 'اجتماع مع ') + n;
  return L('Follow up with ', 'متابعة ') + n;
}

// ── My day ──────────────────────────────────────────────────────────────────
function notReadyNote() {
  return '<div class="w-note">' + IC.warn + '<div>' + L(
    'Tasks, the timeline and automation are waiting for one database update. The screens work, but nothing can be saved yet.',
    'المهام والسجل والأتمتة بانتظار تحديث واحد لقاعدة البيانات. الشاشات تعمل لكن لا يمكن الحفظ بعد.') + '</div></div>';
}
function taskRow(a, showOwner) {
  const l = leadBy(a.lead_id);
  const late = new Date(a.due_at) < new Date();
  const tel = l && phoneOf(l) ? '<a class="w-iconbtn" href="tel:' + esc(phoneOf(l)) + '" title="' + L('Call', 'اتصال') + '" aria-label="' + L('Call', 'اتصال') + '">' + IC.call + '</a>' : '';
  const wa = l && waLink(l) ? '<a class="w-iconbtn wa" target="_blank" rel="noopener" href="' + esc(waLink(l)) + '" title="WhatsApp" aria-label="WhatsApp">' + IC.whatsapp + '</a>' : '';
  return '<div class="w-row">' +
    '<button class="w-check" onclick="NXW.done(' + Number(a.id) + ')" aria-label="' + L('Mark done', 'تم') + '" title="' + L('Mark done', 'تم') + '">' + IC.check + '</button>' +
    '<span class="w-kind ' + esc(a.type) + '">' + (IC[a.type] || IC.task) + '</span>' +
    '<div class="w-main"><div class="w-title" dir="auto">' + esc(actTitle(a)) + '</div><div class="w-meta">' +
      (l ? '<button class="w-link" dir="auto" onclick="NXW.openLead(' + Number(l.id) + ')">' + esc(l.name) + '</button>' : '') +
      (l && l.company ? '<span dir="auto">' + esc(l.company) + '</span>' : '') +
      '<span class="' + (late ? 'late' : '') + '">' + esc(fmtWhen(a.due_at)) + '</span>' +
      (showOwner && a.assigned_name ? '<span dir="auto">' + esc(a.assigned_name) + '</span>' : '') +
      (a.source === 'automation' ? '<span class="w-tag auto">' + L('Automatic', 'تلقائي') + '</span>' : '') +
    '</div></div>' +
    '<div class="w-row-actions">' + tel + wa +
      '<button class="w-iconbtn w-hide-sm" onclick="NXW.snooze(' + Number(a.id) + ')" title="' + L('Move to tomorrow', 'تأجيل للغد') + '" aria-label="' + L('Move to tomorrow', 'تأجيل للغد') + '">' + IC.clock + '</button>' +
    '</div></div>';
}
function greeting() {
  const h = new Date().getHours();
  const first = String(uname()).trim().split(/\s+/)[0] || '';
  const g = h < 12 ? L('Good morning', 'صباح الخير') : (h < 18 ? L('Good afternoon', 'مساء الخير') : L('Good evening', 'مساء الخير'));
  return g + (first && first.indexOf('@') < 0 ? (ar() ? '، ' : ', ') + first : '');
}
async function renderToday(reload) {
  const box = $('w-today'); if (!box) return;
  if (reload) {
    if (!allLeadsList().length && typeof loadLeads === 'function' && !S.triedLeads) { S.triedLeads = true; try { await loadLeads(); } catch (_) {} }
    await Promise.all([loadOpen(), loadTeam()]);
  }
  const team = S.scope === 'team';
  const list = S.open.filter((a) => team || mine(a));
  const t0 = startOfDay(new Date()), t1 = addDays(t0, 1), t2 = addDays(t0, 2), t7 = addDays(t0, 8);
  const g = { late: [], today: [], tomorrow: [], week: [], later: [] };
  list.forEach((a) => { const d = new Date(a.due_at); (d < t0 ? g.late : d < t1 ? g.today : d < t2 ? g.tomorrow : d < t7 ? g.week : g.later).push(a); });
  const lateNow = list.filter((a) => new Date(a.due_at) < new Date() && new Date(a.due_at) >= t0).length;

  let lede;
  if (g.late.length && g.today.length) lede = L('You have <span class="w-late">' + g.late.length + ' overdue</span> and <b>' + g.today.length + ' for today</b>.', 'لديك <span class="w-late">' + g.late.length + ' متأخرة</span> و<b>' + g.today.length + ' لليوم</b>.');
  else if (g.late.length) lede = L('You have <span class="w-late">' + g.late.length + ' overdue</span>. Clear those first.', 'لديك <span class="w-late">' + g.late.length + ' متأخرة</span>. ابدأ بها.');
  else if (g.today.length) lede = L('<b>' + g.today.length + ' to do today</b>' + (lateNow ? ', ' + lateNow + ' already past their time.' : '.'), '<b>' + g.today.length + ' مهام لليوم</b>' + (lateNow ? '، ' + lateNow + ' منها تجاوزت وقتها.' : '.'));
  else lede = L('Nothing is due today. A good time to call new leads.', 'لا شيء مستحق اليوم. وقت مناسب للاتصال بالعملاء الجدد.');

  const group = (key, title, items, cls) => !items.length ? '' :
    '<section class="w-day ' + (cls || '') + '"><div class="w-day-h"><span class="w-day-t">' + title + '</span><span class="w-day-n">' + items.length + '</span></div>' +
    '<div class="w-list">' + items.slice(0, key === 'later' ? 10 : 200).map((a) => taskRow(a, team)).join('') + '</div></section>';
  let main = group('late', L('Overdue', 'متأخرة'), g.late, 'late') + group('today', L('Today', 'اليوم'), g.today) +
    group('tomorrow', L('Tomorrow', 'غداً'), g.tomorrow) + group('week', L('Next 7 days', 'الأيام السبعة القادمة'), g.week) + group('later', L('Later', 'لاحقاً'), g.later);
  if (!main) main = '<div class="w-list"><div class="w-empty"><b>' + L('Your list is clear', 'قائمتك فارغة') + '</b>' +
    L('Add a task, or open a lead and plan the next step.', 'أضف مهمة، أو افتح عميلاً وحدد الخطوة التالية.') +
    '<br><button class="w-btn" onclick="NXW.add({})">' + IC.plus + L('Add a task', 'إضافة مهمة') + '</button></div></div>';

  // Side: new leads nobody has touched, and today's meetings
  const fresh = allLeadsList().filter((l) => (!l.status || l.status === 'New') && !S.touched.has(Number(l.id)))
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  const freshHtml = fresh.slice(0, 7).map((l) => {
    const p = phoneOf(l);
    return '<div class="w-side-row"><span class="w-avatar">' + esc((l.name || '?').trim().charAt(0).toUpperCase()) + '</span>' +
      '<div class="w-side-main"><button class="w-link w-side-t" dir="auto" onclick="NXW.openLead(' + Number(l.id) + ')">' + esc(l.name || '') + '</button>' +
      '<div class="w-side-s" dir="auto">' + esc(l.company || l.source || '') + '</div></div>' +
      (p ? '<a class="w-iconbtn" href="tel:' + esc(p) + '" aria-label="' + L('Call', 'اتصال') + '">' + IC.call + '</a>' : '') +
      '<button class="w-iconbtn" onclick="NXW.add({leadId:' + Number(l.id) + ',type:\'call\'})" aria-label="' + L('Plan a call', 'جدولة اتصال') + '" title="' + L('Plan a call', 'جدولة اتصال') + '">' + IC.plus + '</button></div>';
  }).join('');
  const meets = list.filter((a) => a.type === 'meeting' && new Date(a.due_at) >= t0 && new Date(a.due_at) < t1);
  const meetHtml = meets.map((a) => { const l = leadBy(a.lead_id);
    return '<div class="w-side-row"><span class="w-time">' + esc(fmtTime(a.due_at)) + '</span><div class="w-side-main"><div class="w-side-t" dir="auto">' + esc(actTitle(a)) + '</div>' +
      (l ? '<button class="w-link w-side-s" dir="auto" onclick="NXW.openLead(' + Number(l.id) + ')">' + esc(l.name) + '</button>' : '') + '</div></div>'; }).join('');

  box.innerHTML =
    '<div class="w-head"><div><h1 class="w-h1">' + esc(greeting()) + '</h1><p class="w-lede">' + lede + '</p></div>' +
    '<div class="w-actions">' +
      '<div class="w-seg" role="group" aria-label="' + L('Whose tasks', 'مهام من') + '">' +
        '<button aria-pressed="' + (!team) + '" onclick="NXW.scope(\'mine\')">' + L('Mine', 'مهامي') + '</button>' +
        '<button aria-pressed="' + team + '" onclick="NXW.scope(\'team\')">' + L('Team', 'الفريق') + '</button></div>' +
      '<button class="w-btn" onclick="nav(\'dashboard\', document.querySelector(\'.sidebar .nav-item[onclick*=dashboard]\'))">' + IC.grid + L('Dashboard', 'لوحة التحكم') + '</button>' +
      '<button class="w-btn primary" onclick="NXW.add({})">' + IC.plus + L('Add task', 'إضافة مهمة') + '</button>' +
    '</div></div>' + (S.ready ? '' : notReadyNote()) +
    '<div class="w-grid"><div>' + main + '</div><aside style="display:grid;gap:16px">' +
      '<div class="w-panel"><div class="w-panel-h"><span class="w-panel-t">' + L('New leads nobody has contacted', 'عملاء جدد لم يتواصل معهم أحد') + '</span><span class="w-panel-n">' + fresh.length + '</span></div>' +
        '<div class="w-panel-b">' + (freshHtml || '<div class="w-empty" style="padding:18px">' + L('Every new lead has a next step.', 'كل عميل جديد له خطوة تالية.') + '</div>') +
        (fresh.length > 7 ? '<div style="padding:6px 8px"><button class="w-link" onclick="nav(\'leads\', document.querySelector(\'.sidebar .nav-item[onclick*=leads]\'))">' + L('See all in Leads', 'عرض الكل في العملاء') + '</button></div>' : '') + '</div></div>' +
      '<div class="w-panel"><div class="w-panel-h"><span class="w-panel-t">' + L('Meetings today', 'اجتماعات اليوم') + '</span><span class="w-panel-n">' + meets.length + '</span></div>' +
        '<div class="w-panel-b">' + (meetHtml || '<div class="w-empty" style="padding:18px">' + L('No meetings today.', 'لا اجتماعات اليوم.') + '</div>') + '</div></div>' +
    '</aside></div>';
}
W.scope = (s) => { S.scope = s; renderToday(false); };
W.snooze = async (id) => {
  const d = addDays(startOfDay(new Date()), 1); d.setHours(9, 0, 0, 0);
  try { await api('activities?id=eq.' + Number(id), { method: 'PATCH', body: { due_at: d.toISOString() } }); toast(L('Moved to tomorrow, 9:00', 'تم التأجيل إلى الغد 9:00')); }
  catch (e) { toast(L('Could not move the task', 'تعذر تأجيل المهمة')); }
  refresh();
};
async function refresh() {
  await loadOpen();
  const p = activePage();
  if (p === 'today') renderToday(false);
  if (p === 'lead') renderLead(true);
}
const activePage = () => { const a = document.querySelector('.page.active'); return a ? a.id.replace('page-', '') : ''; };

// Finishing a task. Calls and messages ask what happened, because that is what the next step depends on.
W.done = (id) => {
  const a = S.open.find((x) => Number(x.id) === Number(id)) || S.timeline.find((x) => Number(x.id) === Number(id));
  if (!a) return;
  if (a.type === 'call' || a.type === 'whatsapp' || a.type === 'email') return openOutcome(a);
  finish(a, {});
};
async function finish(a, patch) {
  try {
    await api('activities?id=eq.' + Number(a.id), { method: 'PATCH', body: Object.assign({ done_at: new Date().toISOString() }, patch) });
    toast(L('Done', 'تم'));
  } catch (e) { toast(L('Could not save', 'تعذر الحفظ')); }
  runRules(); refresh();
}
function openOutcome(a) {
  const opts = a.type === 'call' ? ['reached', 'no_answer', 'busy', 'wrong_number', 'booked'] : ['sent', 'replied', 'booked'];
  S.out = { a: a, outcome: opts[0], next: a.type === 'call' ? '' : '' };
  modal(
    esc(actTitle(a)),
    '<div class="w-field"><span>' + L('What happened?', 'ماذا حدث؟') + '</span><div class="w-chips" id="w-out-chips">' +
      opts.map((o, i) => '<button type="button" class="w-chip" aria-pressed="' + (i === 0) + '" onclick="NXW.pick(this,\'' + o + '\')">' + esc(outcomeLabel(o)) + '</button>').join('') + '</div></div>' +
    '<label class="w-field"><span>' + L('Note (optional)', 'ملاحظة (اختياري)') + '</span><textarea class="w-textarea" id="w-out-note" dir="auto"></textarea></label>' +
    '<label class="w-field"><span>' + L('Next follow-up', 'المتابعة التالية') + '</span><select class="w-select" id="w-out-next">' +
      '<option value="">' + L('None', 'لا شيء') + '</option><option value="1">' + L('Tomorrow', 'غداً') + '</option><option value="3">' + L('In 3 days', 'بعد 3 أيام') + '</option><option value="7">' + L('In a week', 'بعد أسبوع') + '</option></select></label>',
    '<button class="w-btn" onclick="NXW.close()">' + L('Cancel', 'إلغاء') + '</button><button class="w-btn primary" onclick="NXW.saveOutcome()">' + L('Save', 'حفظ') + '</button>'
  );
}
W.pick = (btn, o) => { S.out.outcome = o; btn.parentElement.querySelectorAll('.w-chip').forEach((c) => c.setAttribute('aria-pressed', String(c === btn))); };
W.saveOutcome = async () => {
  const a = S.out.a, note = ($('w-out-note').value || '').trim(), next = Number($('w-out-next').value || 0);
  closeModal();
  if (next) {
    const d = addDays(startOfDay(new Date()), next); d.setHours(10, 0, 0, 0);
    try { await insertActivity({ lead_id: a.lead_id, type: a.type, due_at: d.toISOString(), assigned_to: a.assigned_to || uid(), assigned_name: a.assigned_name || uname() }); } catch (_) {}
  }
  finish(a, { outcome: S.out.outcome, body: note || a.body || null });
};

// ── Modal ───────────────────────────────────────────────────────────────────
function modal(title, body, foot, wide) {
  closeModal();
  const o = document.createElement('div');
  o.className = 'w-overlay'; o.id = 'w-overlay';
  o.innerHTML = '<div class="w-modal' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + title + '">' +
    '<div class="w-modal-h"><div class="w-modal-t" dir="auto">' + title + '</div><button class="w-iconbtn" onclick="NXW.close()" aria-label="' + L('Close', 'إغلاق') + '">' + IC.x + '</button></div>' +
    '<div class="w-modal-b" id="w-modal-b">' + body + '</div><div class="w-modal-f" id="w-modal-f">' + foot + '</div></div>';
  o.addEventListener('mousedown', (e) => { if (e.target === o) closeModal(); });
  document.body.appendChild(o);
  const f = o.querySelector('input,textarea,select'); if (f && window.innerWidth > 640) f.focus();
}
function closeModal() { const o = $('w-overlay'); if (o) o.remove(); }
W.close = closeModal;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('w-overlay')) { e.stopPropagation(); closeModal(); } }, true);

// ── Add a task, call or meeting ─────────────────────────────────────────────
W.add = async (o) => {
  o = o || {};
  await loadTeam();
  const type = o.type || 'call';
  const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1);
  if (type === 'meeting') { d.setDate(d.getDate() + 1); d.setHours(10); }
  S.add = { leadId: o.leadId || null, type: type };
  const l = S.add.leadId ? leadBy(S.add.leadId) : null;
  const types = ['call', 'whatsapp', 'email', 'meeting', 'task'];
  modal(
    L('Add to my list', 'إضافة إلى قائمتي'),
    '<div class="w-chips">' + types.map((t) => '<button type="button" class="w-chip" aria-pressed="' + (t === type) + '" onclick="NXW.addType(this,\'' + t + '\')">' + (IC[t] || '') + esc(kindLabel(t)) + '</button>').join('') + '</div>' +
    (l ? '<div class="w-field"><span>' + L('Lead', 'العميل') + '</span><div class="w-input" style="display:flex;align-items:center" dir="auto">' + esc(l.name) + (l.company ? ', ' + esc(l.company) : '') + '</div></div>'
       : '<div class="w-field"><span>' + L('Lead', 'العميل') + '</span><input class="w-input" id="w-add-search" dir="auto" autocomplete="off" placeholder="' + L('Type a name or company', 'اكتب اسماً أو شركة') + '" oninput="NXW.addSearch(this.value)"><div id="w-add-pick"></div></div>') +
    '<label class="w-field"><span>' + L('What needs doing', 'المطلوب') + '</span><input class="w-input" id="w-add-title" dir="auto" placeholder="' + L('Leave empty for a simple follow-up', 'اتركه فارغاً للمتابعة العادية') + '"></label>' +
    '<div class="w-cols"><label class="w-field"><span>' + L('Date', 'التاريخ') + '</span><input type="date" class="w-input" id="w-add-date" value="' + dateInput(d) + '"></label>' +
      '<label class="w-field"><span>' + L('Time', 'الوقت') + '</span><input type="time" class="w-input" id="w-add-time" value="' + timeInput(d) + '"></label>' +
      '<label class="w-field"><span>' + L('For', 'المسؤول') + '</span><select class="w-select" id="w-add-who">' + teamOptions(uid()) + '</select></label></div>',
    '<button class="w-btn" onclick="NXW.close()">' + L('Cancel', 'إلغاء') + '</button><button class="w-btn primary" onclick="NXW.saveAdd()">' + L('Add', 'إضافة') + '</button>'
  );
};
W.addType = (btn, t) => { S.add.type = t; btn.parentElement.querySelectorAll('.w-chip').forEach((c) => c.setAttribute('aria-pressed', String(c === btn))); };
W.addSearch = (q) => {
  const box = $('w-add-pick'); if (!box) return;
  q = String(q || '').trim().toLowerCase(); S.add.leadId = null;
  if (q.length < 2) { box.innerHTML = ''; return; }
  const hits = allLeadsList().filter((l) => ((l.name || '') + ' ' + (l.company || '')).toLowerCase().indexOf(q) >= 0).slice(0, 8);
  box.innerHTML = hits.length ? '<div class="w-pick">' + hits.map((l) => '<button type="button" dir="auto" onclick="NXW.addPick(' + Number(l.id) + ')">' + esc(l.name) + (l.company ? '<small>' + esc(l.company) + '</small>' : '') + '</button>').join('') + '</div>'
    : '<div class="w-sentence" style="padding:6px 2px">' + L('No lead with that name.', 'لا يوجد عميل بهذا الاسم.') + '</div>';
};
W.addPick = (id) => { const l = leadBy(id); S.add.leadId = id; const i = $('w-add-search'); if (i && l) i.value = l.name; const b = $('w-add-pick'); if (b) b.innerHTML = ''; };
W.saveAdd = async () => {
  const title = ($('w-add-title').value || '').trim(), dv = $('w-add-date').value, tv = $('w-add-time').value || '09:00', who = $('w-add-who').value || uid();
  if (!dv) { toast(L('Pick a date', 'اختر تاريخاً')); return; }
  if (!S.add.leadId && !title) { toast(L('Pick a lead or write what needs doing', 'اختر عميلاً أو اكتب المطلوب')); return; }
  const due = new Date(dv + 'T' + tv);
  try {
    await insertActivity({ lead_id: S.add.leadId, type: S.add.type, title: title || null, due_at: due.toISOString(), assigned_to: who, assigned_name: teamName(who) || uname() });
    closeModal(); toast(L('Added', 'تمت الإضافة'));
  } catch (e) { toast(S.ready ? L('Could not save', 'تعذر الحفظ') : L('Saving is not switched on yet', 'الحفظ غير مفعّل بعد')); }
  refresh();
};

// ── Lead page ───────────────────────────────────────────────────────────────
W.openLead = (id) => {
  const cur = activePage(); if (cur && cur !== 'lead') S.back = cur;
  S.leadId = Number(id); S.tab = 'note'; S.navigated = true;
  nav('lead', null);
};
async function loadLeadData() {
  const id = S.leadId; S.timeline = []; S.calls = []; S.enroll = [];
  try { S.timeline = (await api('activities?select=*&lead_id=eq.' + id + '&order=created_at.desc&limit=300')) || []; } catch (_) {}
  try { S.calls = (await api('call_logs?select=id,created_at,duration,call_type,notes,ai_summary,sentiment&lead_id=eq.' + id + '&order=created_at.desc&limit=50')) || []; } catch (_) {}
  try { S.enroll = (await api('sequence_enrollments?select=*&lead_id=eq.' + id)) || []; } catch (_) {}
  if (S.rulesOrg !== org()) { try { await loadRulesData(); } catch (_) {} }
}
function fact(label, html) { return html ? '<div class="w-fact"><dt>' + label + '</dt><dd><bdi>' + html + '</bdi></dd></div>' : ''; }
function tlText(a) {
  if (a.type === 'status') { const m = a.meta || {}; return L('Moved from ' + (m.from || 'New') + ' to ' + (m.to || ''), 'انتقل من ' + statusLabel(m.from || 'New') + ' إلى ' + statusLabel(m.to || '')); }
  if (a.type === 'note') return L('Note', 'ملاحظة');
  if (a.type === 'system') return a.title || L('Update', 'تحديث');
  const what = kindLabel(a.type) + (a.outcome ? (ar() ? '، ' : ', ') + outcomeLabel(a.outcome).toLowerCase() : '');
  if (a.type === 'task') return L('Done: ', 'تم: ') + actTitle(a);
  return a.title ? what + (ar() ? '، ' : ', ') + a.title : what;
}
async function renderLead(reload) {
  const box = $('w-lead'); if (!box || !S.leadId) return;
  let l = leadBy(S.leadId);
  if (!l) { try { const r = await api('leads?select=*&id=eq.' + S.leadId); l = r && r[0]; } catch (_) {} }
  if (!l) { box.innerHTML = '<div class="w-empty"><b>' + L('This lead is not in this workspace', 'هذا العميل ليس في مساحة العمل هذه') + '</b><button class="w-btn" onclick="NXW.goBack()">' + IC.back + L('Back', 'رجوع') + '</button></div>'; return; }
  if (reload !== false) { await Promise.all([loadLeadData(), loadTeam()]); if (Number(S.leadId) !== Number(l.id)) return; }
  const pt = $('page-title'); if (pt) pt.textContent = l.name || L('Lead', 'عميل');
  const from = document.querySelector('.sidebar .nav-item[onclick*="\'' + (S.back === 'pipeline' ? 'pipeline' : (S.back === 'today' ? 'today' : 'leads')) + '\'"]');
  if (from && !document.querySelector('.sidebar .nav-item.active')) from.classList.add('active');

  const p = phoneOf(l), wa = waLink(l);
  const open = S.timeline.filter((a) => !a.done_at && a.due_at).sort((a, b) => new Date(a.due_at) - new Date(b.due_at));
  const hist = S.timeline.filter((a) => a.done_at || !a.due_at).map((a) => ({ at: a.done_at || a.created_at, a: a }));
  S.calls.forEach((c) => hist.push({ at: c.created_at, call: c }));
  hist.push({ at: l.created_at, born: true });
  hist.sort((x, y) => new Date(y.at) - new Date(x.at));

  let lastDay = '', tl = '';
  hist.forEach((h) => {
    if (!h.at) return;
    const dk = dateInput(new Date(h.at));
    if (dk !== lastDay) { lastDay = dk; tl += '<div class="w-tl-day">' + esc(fmtDay(h.at)) + '</div>'; }
    if (h.born) {
      tl += '<div class="w-tl-item"><span class="w-kind">' + IC.system + '</span><div class="w-tl-body"><div class="w-tl-top"><span class="w-tl-what">' + L('Lead added', 'تمت إضافة العميل') + (l.source ? (ar() ? '، المصدر: ' : ', from ') + esc(l.source) : '') + '</span><span class="w-tl-when">' + esc(fmtTime(h.at)) + '</span></div></div></div>';
    } else if (h.call) {
      const c = h.call, mins = c.duration ? Math.max(1, Math.round(c.duration / 60)) : 0;
      tl += '<div class="w-tl-item"><span class="w-kind call">' + IC.call + '</span><div class="w-tl-body"><div class="w-tl-top"><span class="w-tl-what">' + L('Recorded call', 'مكالمة مسجلة') + (mins ? (ar() ? '، ' + mins + ' د' : ', ' + mins + ' min') : '') + '</span><span class="w-tl-when">' + esc(fmtTime(h.at)) + '</span></div>' +
        (c.ai_summary || c.notes ? '<div class="w-tl-text" dir="auto">' + esc(c.ai_summary || c.notes) + '</div>' : '') + '</div></div>';
    } else {
      const a = h.a;
      tl += '<div class="w-tl-item"><span class="w-kind ' + esc(a.type) + '">' + (IC[a.type] || IC.task) + '</span><div class="w-tl-body"><div class="w-tl-top"><span class="w-tl-what" dir="auto">' + esc(tlText(a)) + '</span><span class="w-tl-when">' + esc(fmtTime(h.at)) + '</span></div>' +
        (a.body ? '<div class="w-tl-text" dir="auto">' + esc(a.body) + '</div>' : '') +
        '<div class="w-tl-by">' + (a.source === 'automation' ? '<span class="w-tag auto">' + L('Rule', 'قاعدة') + '</span><span dir="auto">' + esc(a.created_name || '') + '</span>' : '<span dir="auto">' + esc(a.created_name || '') + '</span>') + '</div></div></div>';
    }
  });

  const nextHtml = open.map((a) => taskRow(a, true)).join('') +
    (l.reminder_date ? '<div class="w-row"><span></span><span class="w-kind">' + IC.clock + '</span><div class="w-main"><div class="w-title" dir="auto">' + esc(l.reminder_note || L('Reminder', 'تذكير')) + '</div><div class="w-meta"><span>' + esc(fmtDate(l.reminder_date)) + '</span><span class="w-tag">' + L('Old reminder', 'تذكير قديم') + '</span></div></div><span></span></div>' : '');

  const seqRules = S.rules.filter((r) => r.trigger === 'sequence');
  const seqHtml = seqRules.map((r) => {
    const e = S.enroll.find((x) => Number(x.rule_id) === Number(r.id)); const on = e && !e.stopped_at;
    return '<div class="w-side-row"><div class="w-side-main"><div class="w-side-t" dir="auto">' + esc(r.name) + '</div><div class="w-side-s">' +
      (on ? L('Running since ', 'يعمل منذ ') + esc(fmtDate(e.started_at)) : (e ? L('Stopped', 'متوقف') : L('Not started', 'لم يبدأ'))) + '</div></div>' +
      '<button class="w-btn sm" onclick="NXW.seq(' + Number(r.id) + ',' + (on ? 0 : 1) + ')">' + (on ? L('Stop', 'إيقاف') : L('Start', 'بدء')) + '</button></div>';
  }).join('');

  const tabs = [['note', L('Note', 'ملاحظة')], ['call', L('Log a call', 'تسجيل اتصال')], ['task', L('Task', 'مهمة')], ['meeting', L('Meeting', 'اجتماع')]];
  const statusSel = '<select class="w-status" aria-label="' + L('Stage', 'المرحلة') + '" onchange="NXW.setStatus(this.value)">' +
    STATUSES.map((s) => '<option value="' + s + '"' + ((l.status || 'New') === s ? ' selected' : '') + '>' + esc(statusLabel(s)) + '</option>').join('') + '</select>';
  let val = ''; try { val = l.value ? fmtLeadValue(l.value) : ''; } catch (_) { val = l.value || ''; }

  box.innerHTML =
    '<button class="w-btn quiet w-back" onclick="NXW.goBack()">' + IC.back + L('Back', 'رجوع') + '</button>' +
    '<div class="w-lead-head"><div class="w-lead-id"><div class="w-lead-av">' + esc((l.name || '?').trim().charAt(0).toUpperCase()) + '</div>' +
      '<div style="min-width:0"><div class="w-lead-name" dir="auto">' + esc(l.name || '') + '</div><div class="w-lead-sub" dir="auto">' + esc([l.title, l.company].filter(Boolean).join(ar() ? '، ' : ', ')) + '</div></div></div>' +
      '<div class="w-actions">' + statusSel +
        (p ? '<a class="w-btn" href="tel:' + esc(p) + '">' + IC.call + L('Call', 'اتصال') + '</a>' : '') +
        (wa ? '<a class="w-btn" target="_blank" rel="noopener" href="' + esc(wa) + '">' + IC.whatsapp + 'WhatsApp</a>' : '') +
        (l.email ? '<a class="w-btn" href="mailto:' + esc(l.email) + '">' + IC.email + L('Email', 'بريد') + '</a>' : '') +
        '<button class="w-btn" onclick="editLead(' + Number(l.id) + ')">' + IC.edit + L('Edit', 'تعديل') + '</button></div></div>' +
    (S.ready ? '' : notReadyNote()) +
    '<div class="w-lead-grid"><div style="display:grid;gap:16px">' +
      '<div class="w-panel"><div class="w-panel-h"><span class="w-panel-t">' + L('Details', 'التفاصيل') + '</span></div><dl class="w-facts">' +
        fact(L('Phone', 'الجوال'), p ? '<a href="tel:' + esc(p) + '"><span class="w-ltr">' + esc(p) + '</span></a>' : '') +
        fact(L('Email', 'البريد'), l.email ? '<a href="mailto:' + esc(l.email) + '">' + esc(l.email) + '</a>' : '') +
        fact(L('Company', 'الشركة'), esc(l.company || '')) + fact(L('Job title', 'المسمى'), esc(l.title || '')) +
        fact(L('Source', 'المصدر'), esc(l.source || '')) + fact(L('Value', 'القيمة'), esc(val)) +
        fact(L('Owner', 'المسؤول'), esc(l.assigned || '')) + fact(L('Added', 'أضيف في'), l.created_at ? esc(fmtDate(l.created_at)) : esc(l.date || '')) +
      '</dl></div>' +
      (l.notes ? '<div class="w-panel"><div class="w-panel-h"><span class="w-panel-t">' + L('Notes', 'ملاحظات') + '</span></div><div class="w-notes" dir="auto">' + esc(l.notes) + '</div></div>' : '') +
      (seqRules.length ? '<div class="w-panel"><div class="w-panel-h"><span class="w-panel-t">' + L('Follow-up plan', 'خطة المتابعة') + '</span></div><div class="w-panel-b">' + seqHtml + '</div></div>' : '') +
    '</div><div>' +
      '<div class="w-panel"><div class="w-tabs" role="tablist">' + tabs.map((t) => '<button class="w-tab" role="tab" aria-selected="' + (S.tab === t[0]) + '" onclick="NXW.tab(\'' + t[0] + '\')">' + (IC[t[0] === 'task' ? 'task' : t[0]] || '') + esc(t[1]) + '</button>').join('') + '</div>' +
        '<div class="w-compose" id="w-compose">' + composer() + '</div></div>' +
      (nextHtml ? '<div class="w-section-t">' + L('Next', 'التالي') + '</div><div class="w-list">' + nextHtml + '</div>' : '') +
      '<div class="w-section-t">' + L('History', 'السجل') + '</div><div class="w-tl">' + tl + '</div>' +
    '</div></div>';
}
function composer() {
  const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1);
  const t = addDays(d, 1); t.setHours(10, 0, 0, 0);
  if (S.tab === 'note') return '<textarea class="w-textarea" id="w-c-text" dir="auto" placeholder="' + L('What did you learn about this lead?', 'ماذا عرفت عن هذا العميل؟') + '"></textarea>' +
    '<div class="w-compose-foot"><button class="w-btn primary" onclick="NXW.saveNote()">' + L('Save note', 'حفظ الملاحظة') + '</button></div>';
  if (S.tab === 'call') return '<div class="w-cols"><label class="w-field"><span>' + L('Result', 'النتيجة') + '</span><select class="w-select" id="w-c-outcome">' +
      ['reached', 'no_answer', 'busy', 'wrong_number', 'booked'].map((o) => '<option value="' + o + '">' + esc(outcomeLabel(o)) + '</option>').join('') + '</select></label>' +
      '<label class="w-field"><span>' + L('Next follow-up', 'المتابعة التالية') + '</span><select class="w-select" id="w-c-next"><option value="">' + L('None', 'لا شيء') + '</option><option value="1">' + L('Tomorrow', 'غداً') + '</option><option value="3">' + L('In 3 days', 'بعد 3 أيام') + '</option><option value="7">' + L('In a week', 'بعد أسبوع') + '</option></select></label></div>' +
    '<textarea class="w-textarea" id="w-c-text" dir="auto" placeholder="' + L('What was said', 'ما الذي قيل') + '"></textarea>' +
    '<div class="w-compose-foot"><button class="w-btn primary" onclick="NXW.saveCall()">' + L('Save call', 'حفظ الاتصال') + '</button></div>';
  if (S.tab === 'task') return '<div class="w-cols"><label class="w-field"><span>' + L('Type', 'النوع') + '</span><select class="w-select" id="w-c-kind">' +
      ['call', 'whatsapp', 'email', 'task'].map((k) => '<option value="' + k + '">' + esc(kindLabel(k)) + '</option>').join('') + '</select></label>' +
      '<label class="w-field"><span>' + L('Date', 'التاريخ') + '</span><input type="date" class="w-input" id="w-c-date" value="' + dateInput(d) + '"></label>' +
      '<label class="w-field"><span>' + L('Time', 'الوقت') + '</span><input type="time" class="w-input" id="w-c-time" value="' + timeInput(d) + '"></label>' +
      '<label class="w-field"><span>' + L('For', 'المسؤول') + '</span><select class="w-select" id="w-c-who">' + teamOptions(uid()) + '</select></label></div>' +
    '<input class="w-input" id="w-c-title" dir="auto" placeholder="' + L('What needs doing (optional)', 'المطلوب (اختياري)') + '">' +
    '<div class="w-compose-foot"><button class="w-btn primary" onclick="NXW.saveTask(\'task\')">' + L('Add task', 'إضافة المهمة') + '</button></div>';
  return '<div class="w-cols"><label class="w-field"><span>' + L('Date', 'التاريخ') + '</span><input type="date" class="w-input" id="w-c-date" value="' + dateInput(t) + '"></label>' +
      '<label class="w-field"><span>' + L('Time', 'الوقت') + '</span><input type="time" class="w-input" id="w-c-time" value="' + timeInput(t) + '"></label>' +
      '<label class="w-field"><span>' + L('For', 'المسؤول') + '</span><select class="w-select" id="w-c-who">' + teamOptions(uid()) + '</select></label></div>' +
    '<input class="w-input" id="w-c-title" dir="auto" placeholder="' + L('Subject, place or link', 'الموضوع أو المكان أو الرابط') + '">' +
    '<div class="w-compose-foot"><button class="w-btn primary" onclick="NXW.saveTask(\'meeting\')">' + L('Book meeting', 'حجز الاجتماع') + '</button></div>';
}
W.tab = (t) => { S.tab = t; const c = $('w-compose'); if (c) c.innerHTML = composer(); document.querySelectorAll('#w-lead .w-tab').forEach((b) => b.setAttribute('aria-selected', String(b.getAttribute('onclick').indexOf("'" + t + "'") > 0))); };
W.goBack = () => { const p = S.back || 'leads'; nav(p, document.querySelector('.sidebar .nav-item[onclick*="\'' + p + '\'"]')); };
const saveFail = () => toast(S.ready ? L('Could not save', 'تعذر الحفظ') : L('Saving is not switched on yet', 'الحفظ غير مفعّل بعد'));
W.saveNote = async () => {
  const v = ($('w-c-text').value || '').trim(); if (!v) { toast(L('Write the note first', 'اكتب الملاحظة أولاً')); return; }
  try { await insertActivity({ lead_id: S.leadId, type: 'note', body: v, done_at: new Date().toISOString() }); toast(L('Note saved', 'تم حفظ الملاحظة')); } catch (e) { saveFail(); return; }
  S.touched.add(S.leadId); renderLead(true);
};
W.saveCall = async () => {
  const outcome = $('w-c-outcome').value, next = Number($('w-c-next').value || 0), v = ($('w-c-text').value || '').trim();
  try {
    await insertActivity({ lead_id: S.leadId, type: 'call', outcome: outcome, body: v || null, done_at: new Date().toISOString() });
    if (next) { const d = addDays(startOfDay(new Date()), next); d.setHours(10, 0, 0, 0); await insertActivity({ lead_id: S.leadId, type: 'call', due_at: d.toISOString(), assigned_to: uid(), assigned_name: uname() }); }
    toast(L('Call saved', 'تم حفظ الاتصال'));
  } catch (e) { saveFail(); return; }
  runRules(); await loadOpen(); renderLead(true);
};
W.saveTask = async (mode) => {
  const dv = $('w-c-date').value, tv = $('w-c-time').value || '09:00', who = $('w-c-who').value || uid(), title = ($('w-c-title').value || '').trim();
  if (!dv) { toast(L('Pick a date', 'اختر تاريخاً')); return; }
  const type = mode === 'meeting' ? 'meeting' : $('w-c-kind').value;
  try { await insertActivity({ lead_id: S.leadId, type: type, title: title || null, due_at: new Date(dv + 'T' + tv).toISOString(), assigned_to: who, assigned_name: teamName(who) || uname() }); toast(mode === 'meeting' ? L('Meeting booked', 'تم حجز الاجتماع') : L('Task added', 'تمت إضافة المهمة')); }
  catch (e) { saveFail(); return; }
  await loadOpen(); renderLead(true);
};
W.setStatus = async (s) => { try { await quickStatus(Number(S.leadId), s); } catch (_) {} setTimeout(() => renderLead(true), 500); };
W.seq = async (ruleId, start) => {
  const e = S.enroll.find((x) => Number(x.rule_id) === Number(ruleId));
  try {
    if (start && e) await api('sequence_enrollments?id=eq.' + Number(e.id), { method: 'PATCH', body: { stopped_at: null, stop_reason: null, started_at: new Date().toISOString() } });
    else if (start) await api('sequence_enrollments', { method: 'POST', body: { rule_id: Number(ruleId), org_id: org(), lead_id: S.leadId } });
    else if (e) await api('sequence_enrollments?id=eq.' + Number(e.id), { method: 'PATCH', body: { stopped_at: new Date().toISOString(), stop_reason: 'manual' } });
    toast(start ? L('Follow-up plan started', 'بدأت خطة المتابعة') : L('Follow-up plan stopped', 'توقفت خطة المتابعة'));
  } catch (err) { saveFail(); }
  runRules(); renderLead(true);
};

// ── Automation ──────────────────────────────────────────────────────────────
const TASK_STEP = (day, type, en, a) => ({ day: day, type: type, title: en, title_ar: a });
const RECIPES = [
  { key: 'new_call', en: 'Call every new lead the same day', ar: 'اتصل بكل عميل جديد في نفس اليوم',
    when: ['When a lead is added', 'عند إضافة عميل'], then: ['Create a call task for today, for the lead\'s owner', 'أنشئ مهمة اتصال لليوم للمسؤول عن العميل'],
    rule: { trigger: 'lead_created', config: {}, actions: [{ do: 'task', type: 'call', title: 'Call {name}', due_days: 0, assign: 'owner' }] } },
  { key: 'seq_137', en: 'Follow up on day 1, 3 and 7', ar: 'متابعة في اليوم 1 و3 و7',
    when: ['After a lead is added', 'بعد إضافة عميل'], then: ['Call on day 1, WhatsApp on day 3, last call on day 7. Stops when the lead answers or moves on', 'اتصال في اليوم 1، واتساب في اليوم 3، اتصال أخير في اليوم 7. تتوقف عند رد العميل أو انتقاله'],
    rule: { trigger: 'sequence', config: { auto: true, stop_statuses: ['Qualified', 'Converted', 'Unqualified'], steps: [
      { day: 1, type: 'call', title: 'Follow up with {name}' }, { day: 3, type: 'whatsapp', title: 'Send {name} a WhatsApp' }, { day: 7, type: 'call', title: 'Last follow-up call to {name}' }] }, actions: [] } },
  { key: 'idle_7', en: 'Catch leads that went quiet', ar: 'التقط العملاء المنسيين',
    when: ['When a lead has had no activity for 7 days', 'عند مرور 7 أيام بدون أي نشاط'], then: ['Create a follow-up task for the lead\'s owner', 'أنشئ مهمة متابعة للمسؤول عن العميل'],
    rule: { trigger: 'no_activity', config: { days: 7, statuses: ['New', 'In Progress'] }, actions: [{ do: 'task', type: 'call', title: 'Check in with {name}', due_days: 0, assign: 'owner' }] } },
  { key: 'qualified_meet', en: 'Book a meeting once a lead is qualified', ar: 'احجز اجتماعاً عند تأهيل العميل',
    when: ['When a lead moves to Qualified', 'عند انتقال العميل إلى مؤهل'], then: ['Create a task to book a meeting within a day', 'أنشئ مهمة لحجز اجتماع خلال يوم'],
    rule: { trigger: 'status_changed', config: { to: 'Qualified' }, actions: [{ do: 'task', type: 'meeting', title: 'Book a meeting with {name}', due_days: 1, assign: 'owner' }] } },
  { key: 'won_invoice', en: 'Send the invoice after a win', ar: 'أرسل الفاتورة بعد الفوز',
    when: ['When a lead moves to Converted', 'عند انتقال العميل إلى تم التحويل'], then: ['Create a task to send the invoice the same day', 'أنشئ مهمة لإرسال الفاتورة في نفس اليوم'],
    rule: { trigger: 'status_changed', config: { to: 'Converted' }, actions: [{ do: 'task', type: 'task', title: 'Send the invoice to {name}', due_days: 0, assign: 'owner' }] } },
];
const TITLE_AR = {
  'Call {name}': 'اتصل بـ {name}', 'Follow up with {name}': 'تابع مع {name}', 'Send {name} a WhatsApp': 'أرسل واتساب إلى {name}',
  'Last follow-up call to {name}': 'اتصال المتابعة الأخير بـ {name}', 'Check in with {name}': 'اطمئن على {name}',
  'Book a meeting with {name}': 'احجز اجتماعاً مع {name}', 'Send the invoice to {name}': 'أرسل الفاتورة إلى {name}',
};
const defTitle = (en) => (ar() && TITLE_AR[en]) || en;
async function loadRulesData() {
  S.rulesOrg = org(); S.rules = [];
  if (!org()) return;
  S.rules = (await api('automation_rules?select=*&org_id=eq.' + org() + '&order=created_at.asc')) || [];
}
function describe(r) {
  const c = r.config || {}; let when;
  if (r.trigger === 'lead_created') when = L('When a lead is added', 'عند إضافة عميل') + (c.source ? L(' from ' + c.source, ' من ' + c.source) : '');
  else if (r.trigger === 'status_changed') when = c.to ? L('When a lead moves to ' + c.to, 'عند انتقال العميل إلى ' + statusLabel(c.to)) : L('When a lead changes stage', 'عند تغيّر مرحلة العميل');
  else if (r.trigger === 'no_activity') when = L('When a lead has had no activity for ' + (c.days || 7) + ' days', 'عند مرور ' + (c.days || 7) + ' أيام بدون نشاط');
  else {
    const days = (c.steps || []).map((s) => s.day).join(ar() ? ' و' : ', ');
    return (c.auto ? L('For every new lead', 'لكل عميل جديد') : L('For leads you start it on', 'للعملاء الذين تبدأها لهم')) + L(', follow up on day ' + days, '، متابعة في اليوم ' + days);
  }
  const acts = (r.actions || []).map((a) => {
    if (a.do === 'task') return L('create a ' + kindLabel(a.type).toLowerCase() + ' task' + (Number(a.due_days) ? ' due in ' + a.due_days + ' day' + (Number(a.due_days) > 1 ? 's' : '') : ' for the same day'), 'أنشئ مهمة ' + kindLabel(a.type) + (Number(a.due_days) ? ' بعد ' + a.due_days + ' يوم' : ' لنفس اليوم'));
    if (a.do === 'status') return L('move it to ' + a.to, 'انقله إلى ' + statusLabel(a.to));
    if (a.do === 'assign') return L('assign it to ' + a.to, 'أسنده إلى ' + a.to);
    if (a.do === 'note') return L('add a note', 'أضف ملاحظة');
    return '';
  }).filter(Boolean);
  return when + (acts.length ? (ar() ? '، ' : ', ') + acts.join(ar() ? '، ثم ' : ', then ') : '');
}
async function renderRules(reload) {
  const box = $('w-auto'); if (!box) return;
  if (reload) { try { await loadRulesData(); } catch (_) {} await loadTeam(); }
  const have = new Set(S.rules.map((r) => r.name));
  const recipes = RECIPES.filter((x) => !have.has(x.en) && !have.has(x.ar));
  const rules = S.rules.map((r) => '<div class="w-rule' + (r.enabled ? '' : ' off') + '">' +
    '<button class="w-switch" role="switch" aria-checked="' + !!r.enabled + '" aria-label="' + L('Turn rule on or off', 'تشغيل أو إيقاف القاعدة') + '" onclick="NXW.toggleRule(' + Number(r.id) + ')"></button>' +
    '<div style="min-width:0"><div class="w-rule-name" dir="auto">' + esc(r.name) + '</div><div class="w-rule-desc" dir="auto">' + esc(describe(r)) + '</div>' +
      (r.last_error ? '<div class="w-rule-stat err">' + L('Last run failed: ', 'فشل آخر تشغيل: ') + esc(r.last_error) + '</div>'
        : '<div class="w-rule-stat">' + (r.run_count ? L('Ran ' + r.run_count + ' times, last on ', 'عملت ' + r.run_count + ' مرة، آخرها ') + esc(fmtWhen(r.last_run_at)) : L('Has not run yet', 'لم تعمل بعد')) + '</div>') + '</div>' +
    '<div class="w-row-actions"><button class="w-iconbtn" onclick="NXW.editRule(' + Number(r.id) + ')" aria-label="' + L('Edit', 'تعديل') + '" title="' + L('Edit', 'تعديل') + '">' + IC.edit + '</button>' +
      '<button class="w-iconbtn" onclick="NXW.deleteRule(' + Number(r.id) + ')" aria-label="' + L('Delete', 'حذف') + '" title="' + L('Delete', 'حذف') + '">' + IC.trash + '</button></div></div>').join('');
  box.innerHTML =
    '<div class="w-head"><div><h1 class="w-h1">' + L('Automation', 'الأتمتة') + '</h1><p class="w-lede">' +
      L('Rules do the routine work. They create follow-up tasks and move leads, so nobody has to remember.', 'القواعد تقوم بالعمل الروتيني. تنشئ مهام المتابعة وتنقل العملاء حتى لا ينسى أحد.') + '</p></div>' +
    '<div class="w-actions">' + (S.rules.length ? '<button class="w-btn" onclick="NXW.runNow()">' + IC.play + L('Run now', 'تشغيل الآن') + '</button>' : '') +
      '<button class="w-btn primary" onclick="NXW.editRule(0)">' + IC.plus + L('New rule', 'قاعدة جديدة') + '</button></div></div>' +
    (S.ready ? '' : notReadyNote()) +
    (!org() ? '<div class="w-note">' + IC.warn + '<div>' + L('Pick a workspace first. Rules belong to one workspace.', 'اختر مساحة عمل أولاً. القواعد تتبع مساحة عمل واحدة.') + '</div></div>' : '') +
    '<div class="w-panel" style="margin-bottom:26px"><div class="w-panel-h"><span class="w-panel-t">' + L('Your rules', 'قواعدك') + '</span><span class="w-panel-n">' + S.rules.length + '</span></div>' +
      (rules || '<div class="w-empty"><b>' + L('No rules yet', 'لا توجد قواعد بعد') + '</b>' + L('Pick a ready-made rule below. You can change it afterwards.', 'اختر قاعدة جاهزة من الأسفل. يمكنك تعديلها لاحقاً.') + '</div>') + '</div>' +
    (recipes.length ? '<div class="w-section-t" style="margin-top:0">' + L('Ready-made rules', 'قواعد جاهزة') + '</div><div class="w-recipes">' +
      recipes.map((x) => '<button class="w-recipe" onclick="NXW.addRecipe(\'' + x.key + '\')"><div class="w-recipe-when">' + IC.bolt + '<span>' + esc(L(x.when[0], x.when[1])) + '</span></div>' +
        '<div class="w-recipe-then">' + IC.status + '<span>' + esc(L(x.then[0], x.then[1])) + '</span></div><div class="w-recipe-add">' + L('Add this rule', 'أضف هذه القاعدة') + '</div></button>').join('') + '</div>' : '') +
    '<p class="w-sentence" style="margin-top:18px">' + L('Rules run every 10 minutes, and right after you add or move a lead. They create tasks and update leads. They do not message customers.', 'تعمل القواعد كل 10 دقائق، وفور إضافة عميل أو نقله. تنشئ مهام وتحدّث العملاء. لا ترسل رسائل للعملاء.') + '</p>';
}
const ruleFail = (e) => toast(!S.ready ? L('Automation is not switched on yet', 'الأتمتة غير مفعّلة بعد') : (e && (e.status === 403 || e.code === '42501') ? L('Only admins and managers can change rules', 'تعديل القواعد للمدراء والمشرفين فقط') : L('Could not save the rule', 'تعذر حفظ القاعدة')));
W.addRecipe = async (key) => {
  const x = RECIPES.find((r) => r.key === key); if (!x) return;
  if (!org()) { toast(L('Pick a workspace first', 'اختر مساحة عمل أولاً')); return; }
  const rule = JSON.parse(JSON.stringify(x.rule));
  if (ar()) {
    (rule.actions || []).forEach((a) => { if (a.title && TITLE_AR[a.title]) a.title = TITLE_AR[a.title]; });
    ((rule.config || {}).steps || []).forEach((st) => { if (st.title && TITLE_AR[st.title]) st.title = TITLE_AR[st.title]; });
  }
  try { await api('automation_rules', { method: 'POST', body: Object.assign({ org_id: org(), name: L(x.en, x.ar), enabled: true }, rule) }); toast(L('Rule added and switched on', 'أضيفت القاعدة وتم تشغيلها')); }
  catch (e) { ruleFail(e); }
  renderRules(true);
};
W.toggleRule = async (id) => { const r = S.rules.find((x) => Number(x.id) === Number(id)); if (!r) return;
  try { await api('automation_rules?id=eq.' + Number(id), { method: 'PATCH', body: { enabled: !r.enabled, updated_at: new Date().toISOString() } }); } catch (e) { ruleFail(e); }
  renderRules(true); };
W.deleteRule = async (id) => { const r = S.rules.find((x) => Number(x.id) === Number(id)); if (!r) return;
  modal(L('Delete this rule?', 'حذف هذه القاعدة؟'), '<p class="w-sentence" dir="auto">' + esc(r.name) + '. ' + L('Tasks it already created stay in place.', 'المهام التي أنشأتها ستبقى.') + '</p>',
    '<button class="w-btn" onclick="NXW.close()">' + L('Keep it', 'إبقاء') + '</button><button class="w-btn danger" onclick="NXW.reallyDelete(' + Number(id) + ')">' + L('Delete rule', 'حذف القاعدة') + '</button>'); };
W.reallyDelete = async (id) => { closeModal(); try { await api('automation_rules?id=eq.' + Number(id), { method: 'DELETE' }); toast(L('Rule deleted', 'تم حذف القاعدة')); } catch (e) { ruleFail(e); } renderRules(true); };
W.runNow = async () => {
  try { const n = await api('rpc/nx_automation_run', { method: 'POST', body: { p_org: org() } }); toast(n ? L(n + ' actions done', 'تم تنفيذ ' + n + ' إجراء') : L('Nothing to do right now', 'لا يوجد ما يُنفّذ الآن')); }
  catch (e) { ruleFail(e); }
  renderRules(true); loadOpen();
};

// Rule editor
W.editRule = async (id) => {
  await loadTeam();
  const r = id ? S.rules.find((x) => Number(x.id) === Number(id)) : null;
  S.draft = r ? JSON.parse(JSON.stringify({ id: r.id, name: r.name, trigger: r.trigger, config: r.config || {}, actions: r.actions || [] }))
    : { id: 0, name: '', trigger: 'lead_created', config: {}, actions: [{ do: 'task', type: 'call', title: defTitle('Call {name}'), due_days: 0, assign: 'owner' }] };
  modal(r ? L('Edit rule', 'تعديل القاعدة') : L('New rule', 'قاعدة جديدة'), editorBody(),
    '<button class="w-btn" onclick="NXW.close()">' + L('Cancel', 'إلغاء') + '</button><button class="w-btn primary" onclick="NXW.saveRule()">' + L('Save rule', 'حفظ القاعدة') + '</button>', true);
};
function editorBody() {
  const d = S.draft, c = d.config || {};
  const trig = [['lead_created', L('A lead is added', 'إضافة عميل')], ['status_changed', L('A lead changes stage', 'تغيّر مرحلة العميل')], ['no_activity', L('A lead goes quiet', 'عميل بلا نشاط')], ['sequence', L('Follow-up plan over several days', 'خطة متابعة على عدة أيام')]];
  let cond = '';
  if (d.trigger === 'lead_created') cond = '<label class="w-field"><span>' + L('Only from this source (optional)', 'من هذا المصدر فقط (اختياري)') + '</span><input class="w-input" dir="auto" data-p="config.source" value="' + esc(c.source || '') + '" oninput="NXW.d(this)"></label>';
  if (d.trigger === 'status_changed') cond = '<label class="w-field"><span>' + L('Moves to', 'ينتقل إلى') + '</span><select class="w-select" data-p="config.to" onchange="NXW.d(this)"><option value="">' + L('Any stage', 'أي مرحلة') + '</option>' +
    STATUSES.map((s) => '<option value="' + s + '"' + (c.to === s ? ' selected' : '') + '>' + esc(statusLabel(s)) + '</option>').join('') + '</select></label>';
  if (d.trigger === 'no_activity') cond = '<label class="w-field"><span>' + L('Days without activity', 'أيام بدون نشاط') + '</span><input type="number" min="1" max="365" class="w-input" data-p="config.days" data-n="1" value="' + esc(c.days || 7) + '" oninput="NXW.d(this)"></label>';
  let then;
  if (d.trigger === 'sequence') {
    const steps = c.steps || [];
    then = '<label style="display:flex;gap:8px;align-items:center;font-size:13.5px;color:var(--text)"><input type="checkbox" data-p="config.auto" data-b="1"' + (c.auto ? ' checked' : '') + ' onchange="NXW.d(this)">' + L('Start it for every new lead', 'ابدأها لكل عميل جديد') + '</label>' +
      '<div class="w-field"><span>' + L('Steps', 'الخطوات') + '</span><div style="display:grid;gap:8px">' + steps.map((s, i) =>
        '<div class="w-step"><input type="number" min="0" max="365" class="w-input" aria-label="' + L('Day', 'اليوم') + '" data-p="config.steps.' + i + '.day" data-n="1" value="' + esc(s.day) + '" oninput="NXW.d(this)">' +
        '<select class="w-select" aria-label="' + L('Type', 'النوع') + '" data-p="config.steps.' + i + '.type" onchange="NXW.d(this)">' + ['call', 'whatsapp', 'email', 'task'].map((k) => '<option value="' + k + '"' + (s.type === k ? ' selected' : '') + '>' + esc(kindLabel(k)) + '</option>').join('') + '</select>' +
        '<input class="w-input w-step-title" dir="auto" aria-label="' + L('Task title', 'عنوان المهمة') + '" data-p="config.steps.' + i + '.title" value="' + esc(s.title || '') + '" oninput="NXW.d(this)">' +
        '<button class="w-iconbtn" onclick="NXW.dStep(' + i + ')" aria-label="' + L('Remove step', 'حذف الخطوة') + '">' + IC.x + '</button></div>').join('') + '</div>' +
      '<div><button class="w-btn sm" onclick="NXW.dStep(-1)">' + IC.plus + L('Add a step', 'إضافة خطوة') + '</button></div>' +
      '<span>' + L('The first box is the day number after the start. The plan stops when the lead answers or leaves New and In Progress.', 'الخانة الأولى هي رقم اليوم بعد البدء. تتوقف الخطة عند رد العميل أو خروجه من جديد وقيد التنفيذ.') + '</span></div>';
  } else {
    then = '<div class="w-field"><span>' + L('Then', 'ثم') + '</span><div style="display:grid;gap:10px">' + (d.actions || []).map((a, i) => {
      let params = '';
      if (a.do === 'task') params = '<label class="w-field"><span>' + L('Type', 'النوع') + '</span><select class="w-select" data-p="actions.' + i + '.type" onchange="NXW.d(this)">' + ['call', 'whatsapp', 'email', 'meeting', 'task'].map((k) => '<option value="' + k + '"' + (a.type === k ? ' selected' : '') + '>' + esc(kindLabel(k)) + '</option>').join('') + '</select></label>' +
        '<label class="w-field"><span>' + L('Title ({name} is the lead)', 'العنوان ({name} هو العميل)') + '</span><input class="w-input" dir="auto" data-p="actions.' + i + '.title" value="' + esc(a.title || '') + '" oninput="NXW.d(this)"></label>' +
        '<label class="w-field"><span>' + L('Due after (days)', 'بعد (أيام)') + '</span><input type="number" min="0" max="365" class="w-input" data-p="actions.' + i + '.due_days" data-n="1" value="' + esc(a.due_days || 0) + '" oninput="NXW.d(this)"></label>';
      if (a.do === 'status') params = '<select class="w-select" aria-label="' + L('Stage', 'المرحلة') + '" data-p="actions.' + i + '.to" onchange="NXW.d(this)">' + STATUSES.map((s) => '<option value="' + s + '"' + (a.to === s ? ' selected' : '') + '>' + esc(statusLabel(s)) + '</option>').join('') + '</select>';
      if (a.do === 'assign') params = '<select class="w-select" aria-label="' + L('Team member', 'عضو الفريق') + '" data-p="actions.' + i + '.to" onchange="NXW.d(this)"><option value="">' + L('Choose', 'اختر') + '</option>' + S.team.map((t) => '<option value="' + esc(t.name) + '"' + (a.to === t.name ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('') + '</select>';
      if (a.do === 'note') params = '<input class="w-input" dir="auto" aria-label="' + L('Note text', 'نص الملاحظة') + '" data-p="actions.' + i + '.text" value="' + esc(a.text || '') + '" oninput="NXW.d(this)">';
      return '<div class="w-act"><select class="w-select" aria-label="' + L('Action', 'الإجراء') + '" data-p="actions.' + i + '.do" data-r="1" onchange="NXW.d(this)">' +
        [['task', L('Create a task', 'أنشئ مهمة')], ['status', L('Move to stage', 'انقل إلى مرحلة')], ['assign', L('Assign to', 'أسند إلى')], ['note', L('Add a note', 'أضف ملاحظة')]].map((o) => '<option value="' + o[0] + '"' + (a.do === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>' +
        '<div class="w-act-params">' + params + '</div><button class="w-iconbtn" onclick="NXW.dAct(' + i + ')" aria-label="' + L('Remove action', 'حذف الإجراء') + '">' + IC.x + '</button></div>';
    }).join('') + '</div><div><button class="w-btn sm" onclick="NXW.dAct(-1)">' + IC.plus + L('Add an action', 'إضافة إجراء') + '</button></div></div>';
  }
  return '<label class="w-field"><span>' + L('Name', 'الاسم') + '</span><input class="w-input" dir="auto" data-p="name" value="' + esc(d.name) + '" oninput="NXW.d(this)" placeholder="' + L('For example: call new leads', 'مثال: الاتصال بالعملاء الجدد') + '"></label>' +
    '<label class="w-field"><span>' + L('When', 'عندما') + '</span><select class="w-select" data-p="trigger" data-r="1" onchange="NXW.d(this)">' + trig.map((t) => '<option value="' + t[0] + '"' + (d.trigger === t[0] ? ' selected' : '') + '>' + esc(t[1]) + '</option>').join('') + '</select></label>' + cond + then;
}
const redraw = () => { const b = $('w-modal-b'); if (b) b.innerHTML = editorBody(); };
W.d = (el) => {
  const path = el.getAttribute('data-p').split('.'); let o = S.draft;
  for (let i = 0; i < path.length - 1; i++) { if (o[path[i]] == null) o[path[i]] = {}; o = o[path[i]]; }
  const k = path[path.length - 1];
  o[k] = el.getAttribute('data-b') ? el.checked : (el.getAttribute('data-n') ? Number(el.value || 0) : el.value);
  if (path[0] === 'trigger') {
    const d = S.draft;
    if (d.trigger === 'sequence') { d.actions = []; d.config = { auto: true, stop_statuses: ['Qualified', 'Converted', 'Unqualified'], steps: [{ day: 1, type: 'call', title: 'Follow up with {name}' }, { day: 3, type: 'whatsapp', title: 'Send {name} a WhatsApp' }, { day: 7, type: 'call', title: 'Last follow-up call to {name}' }] }; }
    else { d.config = d.trigger === 'no_activity' ? { days: 7, statuses: ['New', 'In Progress'] } : {}; if (!d.actions || !d.actions.length) d.actions = [{ do: 'task', type: 'call', title: 'Call {name}', due_days: 0, assign: 'owner' }]; }
  }
  if (k === 'do') {
    const kind = o.do; Object.keys(o).forEach((x) => delete o[x]); o.do = kind;
    if (kind === 'task') Object.assign(o, { type: 'call', title: defTitle('Follow up with {name}'), due_days: 0, assign: 'owner' });
    if (kind === 'status') o.to = 'In Progress';
    if (kind === 'assign') o.to = '';
    if (kind === 'note') o.text = '';
  }
  if (el.getAttribute('data-r')) redraw();
};
W.dStep = (i) => { const c = S.draft.config; c.steps = c.steps || []; if (i < 0) { const last = c.steps[c.steps.length - 1]; c.steps.push({ day: last ? Number(last.day) + 3 : 1, type: 'call', title: defTitle('Follow up with {name}') }); } else c.steps.splice(i, 1); redraw(); };
W.dAct = (i) => { const d = S.draft; d.actions = d.actions || []; if (i < 0) d.actions.push({ do: 'task', type: 'call', title: defTitle('Follow up with {name}'), due_days: 0, assign: 'owner' }); else d.actions.splice(i, 1); redraw(); };
W.saveRule = async () => {
  const d = S.draft; d.name = String(d.name || '').trim();
  if (!org()) { toast(L('Pick a workspace first', 'اختر مساحة عمل أولاً')); return; }
  if (!d.name) { toast(L('Give the rule a name', 'اكتب اسماً للقاعدة')); return; }
  if (d.trigger === 'sequence' && !((d.config.steps || []).length)) { toast(L('Add at least one step', 'أضف خطوة واحدة على الأقل')); return; }
  if (d.trigger !== 'sequence' && !((d.actions || []).length)) { toast(L('Add at least one action', 'أضف إجراء واحداً على الأقل')); return; }
  if ((d.actions || []).some((a) => a.do === 'assign' && !a.to)) { toast(L('Choose who to assign to', 'اختر من تُسند إليه')); return; }
  const body = { name: d.name, trigger: d.trigger, config: d.config || {}, actions: d.trigger === 'sequence' ? [] : d.actions, updated_at: new Date().toISOString() };
  try {
    if (d.id) await api('automation_rules?id=eq.' + Number(d.id), { method: 'PATCH', body: body });
    else await api('automation_rules', { method: 'POST', body: Object.assign({ org_id: org(), enabled: true }, body) });
    closeModal(); toast(L('Rule saved', 'تم حفظ القاعدة'));
  } catch (e) { ruleFail(e); return; }
  renderRules(true);
};

// ── Usage against the plan, on the billing tab ──────────────────────────────
async function renderUsage() {
  const box = $('nx-usage-meter'); if (!box || !org()) return;
  S.usageOrg = org();
  let rows; try { rows = await api('rpc/nx_usage', { method: 'POST', body: { p_org: org() } }); } catch (_) { box.innerHTML = ''; return; }
  const names = { ai_text: L('AI actions', 'عمليات الذكاء الاصطناعي'), places: L('Lead searches', 'عمليات البحث عن عملاء'), campaign_email: L('Campaign emails', 'رسائل الحملات البريدية'), ai_video: L('AI videos', 'فيديوهات الذكاء الاصطناعي') };
  const html = (rows || []).filter((r) => names[r.kind] && (r.allowance + r.addon > 0 || r.used > 0)).map((r) => {
    const cap = r.allowance + r.addon, pct = cap ? Math.min(100, Math.round(r.used / cap * 100)) : 100;
    return '<div class="w-usage-row"><span>' + esc(names[r.kind]) + '</span><div class="w-bar"><i class="' + (pct >= 80 ? 'hot' : '') + '" style="width:' + pct + '%"></i></div><b>' + r.used.toLocaleString() + ' / ' + cap.toLocaleString() + '</b></div>';
  }).join('');
  box.innerHTML = html ? '<div class="w-usage"><div class="w-usage-t">' + L('Used in the last 30 days', 'المستخدم خلال آخر 30 يوماً') + '</div>' + html + '</div>' : '';
}

// ── Wiring into the app ─────────────────────────────────────────────────────
function mount() {
  const dash = $('page-dashboard'); if (!dash || $('page-today')) return;
  [['today', 'w-today'], ['lead', 'w-lead'], ['automation', 'w-auto']].forEach((p) => {
    const d = document.createElement('div'); d.className = 'page'; d.id = 'page-' + p[0];
    d.innerHTML = '<div class="w-page" id="' + p[1] + '"></div>'; dash.parentElement.appendChild(d);
  });
  try { titles.today = 'My day'; titles.lead = 'Lead'; titles.automation = 'Automation'; } catch (_) {}

  const dashNav = document.querySelector('.sidebar .nav-item[onclick*="\'dashboard\'"]');
  if (dashNav) {
    const n = document.createElement('div'); n.className = 'nav-item'; n.id = 'w-nav-today'; n.setAttribute('onclick', "nav('today',this)");
    n.innerHTML = '<span class="icon">' + IC.sun.replace('<svg ', '<svg width="16" height="16" ') + '</span><span data-en="My day" data-ar="يومي">My day</span><span class="badge" id="w-nav-today-n"></span>';
    dashNav.parentElement.insertBefore(n, dashNav);
  }
  const pipeNav = document.querySelector('.sidebar .nav-item[onclick*="\'pipeline\'"]');
  if (pipeNav) {
    const n = document.createElement('div'); n.className = 'nav-item'; n.id = 'w-nav-auto'; n.setAttribute('onclick', "nav('automation',this)");
    n.innerHTML = '<span class="icon">' + IC.bolt.replace('<svg ', '<svg width="16" height="16" ') + '</span><span data-en="Automation" data-ar="الأتمتة">Automation</span>';
    pipeNav.insertAdjacentElement('afterend', n);
  }
  // Phone: the first tab is the salesperson's day
  const home = $('mnav-dashboard');
  if (home) { home.setAttribute('onclick', "mobileNav('today',this)"); const sp = home.querySelector('span'); if (sp) { sp.setAttribute('data-en', 'My day'); sp.setAttribute('data-ar', 'يومي'); sp.textContent = L('My day', 'يومي'); } }

  const more = document.querySelector('#mobile-menu .nx-more-grid'), sample = more && more.querySelector('button');
  if (more && sample) {
    [['automation', IC.bolt, 'Automation', 'الأتمتة'], ['dashboard', IC.grid, 'Dashboard', 'لوحة التحكم']].forEach((m) => {
      const b = document.createElement('button'); b.setAttribute('style', sample.getAttribute('style'));
      b.setAttribute('onclick', "mobileNav('" + m[0] + "',null);toggleMobileMenu()");
      b.innerHTML = m[1].replace('<svg ', '<svg width="22" height="22" ') + '<span data-en="' + m[2] + '" data-ar="' + m[3] + '">' + L(m[2], m[3]) + '</span>';
      more.insertBefore(b, more.firstChild);
    });
  }
  const _nav = window.nav;
  window.nav = function (page, el) {
    _nav(page, el);
    if (page === 'today') { const n = $('w-nav-today'); if (n && !el) { document.querySelectorAll('.nav-item').forEach((x) => x.classList.remove('active')); n.classList.add('active'); } renderToday(true); }
    if (page === 'automation') renderRules(true);
    if (page === 'lead') renderLead(true);
  };
  if (typeof window.syncMobileNav === 'function') {
    const _sync = window.syncMobileNav;
    window.syncMobileNav = function (page) { _sync(page === 'today' ? 'dashboard' : (page === 'dashboard' ? 'more' : page)); };
  }
  if (typeof window.applyTranslations === 'function') {
    const _tr = window.applyTranslations;
    window.applyTranslations = function () { const r = _tr.apply(this, arguments); try { rerender(); } catch (_) {} return r; };
  }
  if (typeof window.switchOrg === 'function') {
    const _sw = window.switchOrg;
    window.switchOrg = function () { const r = _sw.apply(this, arguments); S.team = []; S.teamOrg = undefined; S.rulesOrg = undefined; S.open = []; setTimeout(() => { const p = activePage(); if (p === 'lead') W.goBack(); else rerender(true); }, 700); return r; };
  }
  // Stage changes go into the lead's history, and rules react to them
  if (typeof window.quickStatus === 'function') {
    const _qs = window.quickStatus;
    window.quickStatus = async function (id, ns, el) {
      const before = (leadBy(id) || {}).status || 'New';
      const r = await _qs(id, ns, el);
      const after = (leadBy(id) || {}).status;
      if (after === ns && before !== ns) logStatus(id, before, ns);
      return r;
    };
  }
  if (typeof window.updateLead === 'function') {
    const _ul = window.updateLead;
    window.updateLead = async function (id) {
      const before = (leadBy(id) || {}).status || 'New';
      const r = await _ul.apply(this, arguments);
      setTimeout(async () => {
        try { const x = await api('leads?select=status&id=eq.' + Number(id)); const now = x && x[0] && x[0].status; if (now && now !== before) logStatus(id, before, now); } catch (_) {}
        if (activePage() === 'lead' && Number(S.leadId) === Number(id)) renderLead(true);
      }, 900);
      return r;
    };
  }
  if (typeof window.addLead === 'function') {
    const _al = window.addLead;
    window.addLead = async function () { const r = await _al.apply(this, arguments); setTimeout(runRules, 1200); return r; };
  }
  // A lead's name, and a card on the board, open the lead page
  document.addEventListener('click', (e) => {
    const cell = e.target.closest && e.target.closest('#leads-tbody tr.lead-row > td:first-child');
    if (cell) { const b = cell.parentElement.querySelector('[onclick^="editLead("]'); const m = b && /editLead\((\d+)\)/.exec(b.getAttribute('onclick')); if (m) W.openLead(Number(m[1])); return; }
    const card = e.target.closest && e.target.closest('.deal-card');
    if (card && !e.target.closest('select,button,a')) { const m = /editLead\((\d+)\)/.exec(card.getAttribute('onclick') || ''); if (m) { e.stopPropagation(); e.preventDefault(); W.openLead(Number(m[1])); } }
    if ($('admin-billing') && $('admin-billing').offsetParent !== null && S.usageOrg !== org()) renderUsage();
  }, true);

  document.addEventListener('pointerdown', (e) => { if (e.isTrusted && e.target.closest && e.target.closest('.nav-item, #mobile-nav-bar button')) S.navigated = true; }, true);
  // First screen after sign-in: the day's list (people still in the welcome tour stay on the dashboard)
  let tries = 0;
  const t = setInterval(() => {
    tries++;
    const shown = (el) => !!el && el.offsetWidth > 0;
    const signedIn = uid() && (shown(document.querySelector('.sidebar')) || shown($('mobile-nav-bar')));
    if (signedIn) {
      clearInterval(t); loadOpen();
      let toured = true; try { toured = !!localStorage.getItem('nexcrm_onboarded_' + uid()); } catch (_) {}
      if (!S.navigated && toured && activePage() === 'dashboard') nav('today', $('w-nav-today'));
    } else if (tries > 240) clearInterval(t);
  }, 500);
}
async function logStatus(id, from, to) {
  if (!S.ready) return;
  try { await insertActivity({ lead_id: Number(id), type: 'status', done_at: new Date().toISOString(), meta: { from: from, to: to } }); } catch (_) {}
  runRules();
}
function rerender(reload) {
  const p = activePage();
  if (p === 'today') renderToday(!!reload);
  if (p === 'lead') renderLead(!!reload);
  if (p === 'automation') renderRules(!!reload);
  if ($('nx-usage-meter') && $('nx-usage-meter').innerHTML) renderUsage();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
