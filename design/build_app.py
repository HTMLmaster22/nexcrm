#!/usr/bin/env python3
"""Apply the v3 design to the app. Usage: build_app.py SRC OUT
Markup keeps every id and handler; changes are CSS plus a few render functions."""
import re, sys, pathlib
src, out = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
css = open(pathlib.Path(__file__).with_name('v3.css'), encoding='utf-8').read()

def rep(old, new, count=1):
    global s
    n = s.count(old)
    assert n == count, f'expected {count} of {old[:70]!r}, found {n}'
    s = s.replace(old, new)

def rsub(pattern, new, count=1, flags=re.S):
    global s
    s, n = re.subn(pattern, lambda m: new, s, flags=flags)
    assert n == count, f'expected {count} of /{pattern[:70]}/, found {n}'

# ── A. Fonts: one family for Latin and Arabic (same as the website) ──
rep('<link href="https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:wght@300;400;500&family=Alexandria:wght@600;700;800&display=swap" rel="stylesheet" />',
    '<link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />\n'
    '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet" />')
for fam in ("'Syne'", "'DM Sans'", "'Alexandria'"):   # 'Tajawal' stays: the printed VAT invoice loads it itself
    s = s.replace(fam, "'IBM Plex Sans'")
s = s.replace("font-family:Syne,", "font-family:'IBM Plex Sans',")

# ── B. The v3 layer, last in <head> ──
i = s.index('</head>')
s = s[:i] + '<style id="nx-v3">\n' + css + '</style>\n' + s[i:]

# ── C. Workspace switcher: one control instead of a label, a box and a select ──
a = s.index("  switcher.innerHTML = '<div style=\"padding:0 12px;margin-bottom:8px\">' +")
b = s.index("    '</div>';\n}", a) + len("    '</div>';\n")
s = s[:a] + r"""  const _wsAr = (typeof currentLang !== 'undefined' && currentLang === 'ar');
  const _wsName = currentOrg ? currentOrg.name : (_wsAr ? 'لا توجد مساحة عمل' : 'No workspace');
  const _wsEsc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  switcher.innerHTML = '<div class="nx-ws"><div class="nx-ws-box">' +
      '<span class="nx-ws-av">' + _wsEsc((_wsName.trim()[0] || 'W').toUpperCase()) + '</span>' +
      '<span class="nx-ws-tx"><small data-en="Workspace" data-ar="مساحة العمل">' + (_wsAr ? 'مساحة العمل' : 'Workspace') + '</small><b>' + _wsEsc(_wsName) + '</b></span>' +
      (userOrgs.length > 1
        ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="7 9 12 4 17 9"/><polyline points="7 15 12 20 17 15"/></svg>' +
          '<select aria-label="Switch workspace" onchange="switchOrg(this.value)">' + userOrgs.map(o => '<option value="' + o.id + '"' + (currentOrg && currentOrg.id === o.id ? ' selected' : '') + '>' + _wsEsc(o.name) + '</option>').join('') + '</select>'
        : '') +
    '</div></div>';
""" + s[b:]

# ── D. Dashboard header: greeting + both dates on one line, Customize beside it ──
a = s.index("  widget.style.cssText = 'background:linear-gradient(135deg,rgba(59,130,246,0.15),rgba(139,92,246,0.15));")
b = s.index("  dashPage.insertBefore(widget, dashPage.firstChild);", a)
s = s[:a] + r"""  const _h = now.getHours();
  const _gEn = _h < 12 ? 'Good morning' : (_h < 18 ? 'Good afternoon' : 'Good evening');
  const _gAr = _h < 12 ? 'صباح الخير' : 'مساء الخير';
  const _isAr = (typeof currentLang !== 'undefined' && currentLang === 'ar');
  widget.innerHTML = `
    <div>
      <div class="nx-hello"><span data-en="${_gEn}" data-ar="${_gAr}">${_isAr ? _gAr : _gEn}</span><span id="nx-hello-name"></span></div>
      <div class="nx-today"><bdi>${gregFull}</bdi> · <bdi dir="rtl">${hijriFull}</bdi></div>
    </div>
  `;
  const _bar = document.getElementById('dash-customize-bar');
  if (_bar) widget.appendChild(_bar);
  setTimeout(nxHelloName, 0);
""" + s[b:]
rep("// Add Hijri date widget to dashboard\nfunction renderHijriWidget() {",
    r"""function nxHelloName() {
  const el = document.getElementById('nx-hello-name');
  if (!el || typeof currentUser === 'undefined' || !currentUser) return;
  const full = (currentUser.user_metadata && currentUser.user_metadata.full_name) || '';
  const first = String(full).trim().split(/\s+/)[0];
  el.textContent = first ? ', ' + first : '';
}
// Dashboard header: greeting with today's date in both calendars
function renderHijriWidget() {""")
rep("  setTimeout(function() { if(typeof loadDashboardLayout === 'function') loadDashboardLayout(); }, 600);",
    "  setTimeout(function() { if(typeof loadDashboardLayout === 'function') loadDashboardLayout(); }, 600);\n  setTimeout(function() { try { nxHelloName(); } catch (e) {} }, 1800);")
rep('onclick="toggleDashCustomize()" style="font-size:12px;padding:7px 14px">✏️ Customize</button>',
    'onclick="toggleDashCustomize()" style="font-size:12px;padding:7px 14px"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg> <span data-en="Customize" data-ar="تخصيص">Customize</span></button>')

# ── E. Leads by stage (dashboard) ──
rep("""          <div class="stat-change up">▲ <span data-en="Closed deals" data-ar="صفقات مغلقة">Closed deals</span></div>
        </div>
      </div>
      </div>
""", """          <div class="stat-change up"><span data-en="Closed deals" data-ar="صفقات مغلقة">Closed deals</span></div>
        </div>
      </div>
      <div class="card nx-stages" id="nx-stages" hidden></div>
      </div>
""")
rep("    renderDonut(data);\n    leads = saved;", "    renderDonut(data);\n    try { nxRenderStages(data); } catch (e) {}\n    leads = saved;")
rep("async function loadDashboard() {", r"""const NX_STAGES = [
  { key:'New',         id:'new',    cls:'nx-s-new',  ar:'جديد' },
  { key:'In Progress', id:'active', cls:'nx-s-prog', ar:'قيد المتابعة' },
  { key:'Qualified',   id:'warm',   cls:'nx-s-qual', ar:'مؤهل' },
  { key:'Converted',   id:'won',    cls:'nx-s-conv', ar:'تم التحويل' },
  { key:'Unqualified', id:'lost',   cls:'nx-s-unq',  ar:'غير مؤهل' }
];
const NX_STAGE_OF = { New:'new', 'In Progress':'active', Qualified:'warm', Unqualified:'lost', Converted:'won',
  Warm:'warm', Active:'active', Won:'won', Lost:'lost', Cold:'warm' }; // older values still land somewhere sensible
function nxStageLabel(st) { return (typeof currentLang !== 'undefined' && currentLang === 'ar') ? st.ar : st.key; }
function nxRenderStages(data) {
  const box = document.getElementById('nx-stages');
  if (!box) return;
  const rows = Array.isArray(data) ? data : [];
  if (!rows.length) { box.hidden = true; return; }
  const n = {}; NX_STAGES.forEach(st => n[st.id] = 0);
  rows.forEach(l => { n[NX_STAGE_OF[l.status] || 'new']++; });
  const ar = (typeof currentLang !== 'undefined' && currentLang === 'ar');
  const open = n.new + n.active + n.warm;
  box.hidden = false;
  box.innerHTML =
    '<div class="nx-stages-head"><b data-en="Leads by stage" data-ar="العملاء حسب المرحلة">' + (ar ? 'العملاء حسب المرحلة' : 'Leads by stage') + '</b>' +
    '<span>' + open.toLocaleString() + ' ' + (ar ? 'مفتوح' : 'open') + '</span></div>' +
    '<div class="nx-stages-bar">' + NX_STAGES.filter(st => n[st.id] > 0).map(st => '<i class="' + st.cls + '" style="flex:' + n[st.id] + ' 1 0" title="' + st.key + ': ' + n[st.id] + '"></i>').join('') + '</div>' +
    '<div class="nx-stages-legend">' + NX_STAGES.map(st => '<button type="button" onclick="nav(\'pipeline\', document.querySelector(\'.sidebar .nav-item[onclick*=pipeline]\'))"><i class="' + st.cls + '"></i>' + nxStageLabel(st) + ' <b>' + n[st.id].toLocaleString() + '</b></button>').join('') + '</div>';
}

async function loadDashboard() {""")

# ── F. Pipeline: columns named like the statuses, in order; long columns open 25 at a time ──
a = s.index('        <div class="pipeline" id="pipeline-board">')
b = s.index('    <!-- CONTACTS -->', a)
cols = [('new', 'nx-s-new', 'New', 'جديد'), ('active', 'nx-s-prog', 'In Progress', 'قيد المتابعة'), ('warm', 'nx-s-qual', 'Qualified', 'مؤهل'),
        ('won', 'nx-s-conv', 'Converted', 'تم التحويل'), ('lost', 'nx-s-unq', 'Unqualified', 'غير مؤهل')]
board = '        <div class="pipeline" id="pipeline-board">\n' + ''.join(
    f'''          <div class="pipeline-col">
            <div class="pipeline-col-header"><i class="{cls}"></i><span data-en="{en}" data-ar="{ar}">{en}</span><span class="count" id="pipe-count-{cid}">0</span><span class="nx-col-sum" id="pipe-sum-{cid}"></span></div>
            <div id="pipe-col-{cid}"></div>
          </div>
''' for cid, cls, en, ar in cols) + '        </div>\n      </div>\n    </div>\n\n'
s = s[:a] + board + s[b:]

a = s.index('function renderPipeline() {')
b = s.index('\n}\n', a) + 3
s = s[:a] + r"""const nxPipeShown = {};
function nxPipeMore(id) { nxPipeShown[id] = (nxPipeShown[id] || 25) + 25; renderPipeline(); }
function renderPipeline() {
  const ar = (typeof currentLang !== 'undefined' && currentLang === 'ar');
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const cols = {}; NX_STAGES.forEach(st => cols[st.id] = []);
  let total = 0;
  leads.forEach(l => { cols[NX_STAGE_OF[l.status] || 'new'].push(l); total += leadValue(l.value) || 0; });

  const el = id => document.getElementById(id);
  if (el('pipeline-total')) el('pipeline-total').textContent = 'SAR ' + total.toLocaleString();

  NX_STAGES.forEach(st => {
    const items = cols[st.id];
    const col = el('pipe-col-' + st.id), count = el('pipe-count-' + st.id), sum = el('pipe-sum-' + st.id);
    if (count) count.textContent = items.length.toLocaleString();
    const colTotal = items.reduce((t, l) => t + (leadValue(l.value) || 0), 0);
    if (sum) sum.textContent = colTotal <= 0 ? '' : 'SAR ' + (colTotal >= 1e6 ? (Math.round(colTotal / 1e4) / 100) + 'M' : colTotal.toLocaleString());
    if (!col) return;
    if (!items.length) { col.innerHTML = '<div class="nx-col-empty">' + __t('No leads') + '</div>'; return; }
    const limit = nxPipeShown[st.id] || 25;
    col.innerHTML = items.slice(0, limit).map(l => {
      const val = leadValue(l.value) || 0;
      const who = (l.assigned || '').trim();
      const sub = [l.company, l.title].filter(Boolean).join(' · ');
      const moves = NX_STAGES.filter(o => o.id !== st.id).map(o => '<option value="' + o.key + '">' + nxStageLabel(o) + '</option>').join('');
      return '<div class="deal-card" onclick="editLead(' + l.id + ')">' +
        '<div class="deal-name">' + esc(l.name || '—') + '</div>' +
        (sub ? '<div class="nx-deal-co">' + esc(sub) + '</div>' : '') +
        '<div class="nx-deal-foot">' +
          '<span class="deal-avatar' + (who ? '' : ' none') + '">' + esc(who ? who[0].toUpperCase() : '–') + '</span>' +
          '<span class="who">' + esc(who || (ar ? 'غير مسند' : 'Unassigned')) + '</span>' +
          (val > 0 ? '<span class="deal-value">SAR ' + val.toLocaleString() + '</span>' : '') +
          '<select class="nx-deal-move" aria-label="' + (ar ? 'نقل إلى' : 'Move to') + '" onclick="event.stopPropagation()" onchange="event.stopPropagation(); if(this.value) quickStatus(' + l.id + ', this.value)">' +
            '<option value="">' + (ar ? 'نقل' : 'Move') + '</option>' + moves + '</select>' +
        '</div></div>';
    }).join('') + (items.length > limit
      ? '<button type="button" class="nx-col-more" onclick="nxPipeMore(\'' + st.id + '\')">' + (ar ? 'عرض 25 أخرى' : 'Show 25 more') + ' · ' + (items.length - limit).toLocaleString() + (ar ? ' متبقٍ' : ' left') + '</button>'
      : '');
  });
}
""" + s[b:]

# ── G. Leads list: job title under the name on narrower screens ──
rep("""      <td><div style="font-weight:600">${l.name}</div></td>""",
    """      <td><div style="font-weight:600">${l.name}</div>${l.title ? `<div class="nx-sub" title="${l.title}">${l.title}</div>` : ''}</td>""")

# ── H. Small honesty fixes: no folder emoji, no trend arrows on numbers that aren't trends ──
rep("el('stat-total-sub').textContent = currentOrg ? '📂 ' + currentOrg.name : 'All leads';", "el('stat-total-sub').textContent = currentOrg ? currentOrg.name : 'All leads';")
rep("el('dash-total-sub').textContent = '📂 ' + orgName;", "el('dash-total-sub').textContent = orgName;")
rep("dorg.textContent = orgName ? '📂 ' + orgName : '';", "dorg.textContent = orgName || '';")
rep("""<div class="stat-change up">▲ <span data-en="Awaiting contact" data-ar="في انتظار التواصل">Awaiting contact</span></div>""",
    """<div class="stat-change up"><span data-en="Awaiting contact" data-ar="في انتظار التواصل">Awaiting contact</span></div>""")
rep("""<div class="stat-change down">▼ Not a fit</div>""", """<div class="stat-change down"><span data-en="Not a fit" data-ar="غير مناسب">Not a fit</span></div>""")
rep("el('stat-rate').textContent = '▲ ' + rate + '% ' + __t('conversion rate');", "el('stat-rate').textContent = rate + '% ' + __t('conversion rate');")
rep("""<div class="stat-change up">▲ <span data-en="All deal values" data-ar="كل قيم الصفقات">All deal values</span></div>""",
    """<div class="stat-change up"><span data-en="All deal values" data-ar="كل قيم الصفقات">All deal values</span></div>""")
rep("""<div class="stat-change up">▲ Closed deals</div>""", """<div class="stat-change up"><span data-en="Closed deals" data-ar="صفقات مغلقة">Closed deals</span></div>""")
rep('<div class="card-subtitle">Your real leads organized by status</div>', '<div class="card-subtitle">Every lead, by stage</div>')
rep("'Your real leads organized by status': 'عملاؤك الحقيقيون مرتبون حسب الحالة',", "'Your real leads organized by status': 'عملاؤك الحقيقيون مرتبون حسب الحالة',\n  'Every lead, by stage': 'كل العملاء حسب المرحلة',")

# ── I. Dashboard details ──
rep("""<span style="font-size:12px;color:var(--success);font-weight:600">$' + val.toLocaleString() + '</span>""",
    """<span style="font-size:12.5px;color:var(--text);font-weight:600">SAR ' + val.toLocaleString() + '</span>""")
n_cold = s.count("if(status === 'won' || status === 'lost') return false;")
assert n_cold >= 1
s = s.replace("if(status === 'won' || status === 'lost') return false;", "if(status === 'won' || status === 'lost' || status === 'converted' || status === 'unqualified') return false;")
rep("  const uname = currentUser.email.split('@')[0];",
    "  const uname = ((currentUser.user_metadata && currentUser.user_metadata.full_name) || '').trim() || currentUser.email.split('@')[0];")

# ── J. Leads table headers that had no Arabic ──
rep("                <th>Position</th>\n                <th>Phone</th>\n                <th>Email</th>",
    '                <th><span data-en="Job title" data-ar="المسمى الوظيفي">Job title</span></th>\n                <th><span data-en="Phone" data-ar="الجوال">Phone</span></th>\n                <th><span data-en="Email" data-ar="البريد">Email</span></th>')
rep("                <th>AI Score</th>", '                <th><span data-en="AI score" data-ar="تقييم AI">AI score</span></th>')

# ── K. Arabic details ──
rep("  document.getElementById('page-title').textContent = titles[page];",
    "  document.getElementById('page-title').textContent = nxPageTitle(page);\n  document.getElementById('page-title').dataset.page = page;")
rep("function nav(page, el) {", '''function nxPageTitle(page) {
  if (typeof currentLang === 'undefined' || currentLang !== 'ar') return titles[page];
  const it = document.querySelector('.sidebar .nav-item[onclick*="\\'' + page + '\\'"]');
  const sp = it && it.querySelector('span:not(.icon):not(.badge):not(.nx-pill)');
  return (sp && sp.textContent.trim()) || titles[page];
}
function nav(page, el) {''')
rep("function toggleLang() {\n  currentLang = currentLang === 'en' ? 'ar' : 'en';\n  applyTranslations();\n}",
    "function toggleLang() {\n  currentLang = currentLang === 'en' ? 'ar' : 'en';\n  applyTranslations();\n  try { const pt = document.getElementById('page-title'); if (pt && pt.dataset.page && titles[pt.dataset.page]) pt.textContent = nxPageTitle(pt.dataset.page); nxHelloName(); } catch (e) {}\n}")
rep('letter-spacing:0.5px;margin-right:4px">Source:</span>', 'letter-spacing:0.5px;margin-inline-end:4px" data-en="Source:" data-ar="المصدر:">Source:</span>')
rep("  el.textContent = first ? ', ' + first : '';", "  el.textContent = first ? (((typeof currentLang !== 'undefined' && currentLang === 'ar') ? '، ' : ', ') + first) : '';")
rep("""'<button type="button" onclick="nav(\\'pipeline\\', document.querySelector(\\'.sidebar .nav-item[onclick*=pipeline]\\'))"><i class="' + st.cls + '"></i>' + nxStageLabel(st) + ' <b>'""",
    """'<button type="button" onclick="nav(\\'pipeline\\', document.querySelector(\\'.sidebar .nav-item[onclick*=pipeline]\\'))"><i class="' + st.cls + '"></i><span data-en="' + st.key + '" data-ar="' + st.ar + '">' + nxStageLabel(st) + '</span> <b>'""")
rep("""'<span>' + open.toLocaleString() + ' ' + (ar ? 'مفتوح' : 'open') + '</span></div>'""",
    """'<span>' + open.toLocaleString() + ' <span data-en="open" data-ar="مفتوح">' + (ar ? 'مفتوح' : 'open') + '</span></span></div>'""")
rep("""'<option value="' + o.key + '">' + nxStageLabel(o) + '</option>'""", """'<option value="' + o.key + '" data-en="' + o.key + '" data-ar="' + o.ar + '">' + nxStageLabel(o) + '</option>'""")
rep("""'<span class="who">' + esc(who || (ar ? 'غير مسند' : 'Unassigned')) + '</span>'""",
    """(who ? '<span class="who">' + esc(who) + '</span>' : '<span class="who" data-en="Unassigned" data-ar="غير مسند">' + (ar ? 'غير مسند' : 'Unassigned') + '</span>')""")
rep("""'<option value="">' + (ar ? 'نقل' : 'Move') + '</option>'""", """'<option value="" data-en="Move to…" data-ar="نقل إلى…">' + (ar ? 'نقل إلى…' : 'Move to…') + '</option>'""")
rep("""'<div class="deal-name">' + esc(l.name || '—') + '</div>' +
        (sub ? '<div class="nx-deal-co">' + esc(sub) + '</div>' : '') +""",
    """'<div class="deal-name" dir="auto">' + esc(l.name || '—') + '</div>' +
        (sub ? '<div class="nx-deal-co" dir="auto">' + esc(sub) + '</div>' : '') +""")

# ── L. The NexCRM mark (N with the new-lead dot) wherever the default logo shows ──
MARK = '<svg viewBox="0 0 512 512" aria-hidden="true"><g transform="translate(256 256) scale(1.25) translate(-256 -256)"><polyline points="170,362 170,150 342,362 342,248" fill="none" stroke="#fff" stroke-width="54" stroke-linejoin="round" stroke-linecap="round"/><circle cx="342" cy="156" r="31" fill="#fff" fill-opacity=".7"/></g></svg>'
rep('<div class="logo-icon">N</div>', '<div class="logo-icon">' + MARK + '</div>', 3)
a = s.index('<div id="mobile-logo-icon"'); b = s.index('</div>', a)
assert s[a:b].endswith('>N'), s[a:b][-30:]
s = s[:b-1] + MARK + s[b:]
rep("if(logoIcon) { logoIcon.innerHTML = 'N'; logoIcon.style.background = ''; }", "if(logoIcon) { logoIcon.innerHTML = NX_MARK; logoIcon.style.background = ''; }")
rep("function resetBranding() {", "const NX_MARK = '" + MARK + "';\nfunction resetBranding() {")
a = s.index('<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,'); b = s.index('</svg>" />', a) + len('</svg>" />')
s = s[:a] + '<link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png" /><link rel="icon" type="image/svg+xml" href="favicon.svg" />' + s[b:]

# ── M. Arabic: labels on the Leads page that stayed English ──
rep("""          <div class="stat-label">Total Leads</div>
          <div class="stat-value" id="stat-total">""", """          <div class="stat-label"><span data-en="Total leads" data-ar="إجمالي العملاء">Total leads</span></div>
          <div class="stat-value" id="stat-total">""")
rep("""          <div class="stat-label">New</div>""", """          <div class="stat-label"><span data-en="New" data-ar="جديد">New</span></div>""")
rep("""          <div class="stat-label">Converted</div>""", """          <div class="stat-label"><span data-en="Converted" data-ar="تم التحويل">Converted</span></div>""")
rep("""          <div class="stat-label">Unqualified</div>""", """          <div class="stat-label"><span data-en="Unqualified" data-ar="غير مؤهل">Unqualified</span></div>""")
rep("""              Import
            </button>""", """              <span data-en="Import" data-ar="استيراد">Import</span>
            </button>""")
a = s.index('onclick="exportLeads()"'); b = s.index('</button>', a)
assert s[a:b].rstrip().endswith('Export'), s[a:b][-40:]
s = s[:a] + s[a:b].rstrip()[:-6] + '<span data-en="Export" data-ar="تصدير">Export</span>\n            ' + s[b:]
rep("""onclick="openModal()">＋ Add Lead</button>""", """onclick="openModal()">+ <span data-en="Add lead" data-ar="إضافة عميل">Add lead</span></button>""")
rep("""<span>Admin Panel<span class="admin-badge">ADMIN</span></span>""", """<span><span data-en="Admin Panel" data-ar="لوحة الإدارة">Admin Panel</span><span class="admin-badge" data-en="Admin" data-ar="مدير">Admin</span></span>""")
rep("  const sp = it && it.querySelector('span:not(.icon):not(.badge):not(.nx-pill)');", "  const sp = it && (it.querySelector('[data-en]') || it.querySelector('span:not(.icon):not(.badge):not(.nx-pill)'));")
# status names in the list follow the language
n = s.count("${LEAD_STATUSES.map(s=>`<option value=\"${s}\" ${((l.status||'New')===s)?'selected':''}>${s}</option>`).join('')}")
assert n == 2, n
s = s.replace("${LEAD_STATUSES.map(s=>`<option value=\"${s}\" ${((l.status||'New')===s)?'selected':''}>${s}</option>`).join('')}",
              "${LEAD_STATUSES.map(s=>`<option value=\"${s}\" data-en=\"${s}\" data-ar=\"${nxStatusAr(s)}\" ${((l.status||'New')===s)?'selected':''}>${(typeof currentLang !== 'undefined' && currentLang === 'ar') ? nxStatusAr(s) : s}</option>`).join('')}")
rep("const NX_STAGE_OF = {", "function nxStatusAr(k) { const st = NX_STAGES.find(x => x.key === k); return st ? st.ar : k; }\nconst NX_STAGE_OF = {")

# ── N. Arabic: static labels on Dashboard and Pipeline ──
rep('<div class="card-subtitle">Leads vs Conversions</div>', '<div class="card-subtitle"><span data-en="New leads each month" data-ar="العملاء الجدد كل شهر">New leads each month</span></div>')
rep('<button class="btn btn-ghost" style="font-size:12px;padding:6px 12px">This Year</button>', '<span class="nx-chart-range" data-en="This year" data-ar="هذا العام">This year</span>')
rep('<div class="card-title">Sales Pipeline</div>', '<div class="card-title"><span data-en="Sales pipeline" data-ar="خط المبيعات">Sales pipeline</span></div>')
rep('<div class="card-subtitle">Every lead, by stage</div>', '<div class="card-subtitle"><span data-en="Every lead, by stage" data-ar="كل العملاء حسب المرحلة">Every lead, by stage</span></div>')
rep('<span style="font-size:13px;color:var(--text2)">Total Pipeline:</span>', '<span style="font-size:13px;color:var(--text2)" data-en="Total pipeline:" data-ar="إجمالي الصفقات:">Total pipeline:</span>')
months = [('Jan','يناير'),('Feb','فبراير'),('Mar','مارس'),('Apr','أبريل'),('May','مايو'),('Jun','يونيو'),('Jul','يوليو'),('Aug','أغسطس'),('Sep','سبتمبر'),('Oct','أكتوبر'),('Nov','نوفمبر'),('Dec','ديسمبر')]
for en, ar in months:
    rep(f'<div class="chart-label">{en}</div>', f'<div class="chart-label" data-en="{en}" data-ar="{ar}">{en}</div>')
rep("const src = srcNorm ? ' via <b>' + srcNorm + '</b>' : '';", "const _fAr = (typeof currentLang !== 'undefined' && currentLang === 'ar');\n    const src = srcNorm ? (_fAr ? ' عبر <b>' : ' via <b>') + srcNorm + '</b>' : '';")
rep("""<div><div class="activity-text">New lead: <b>${l.name||'Unknown'}</b>${src}</div>""", """<div><div class="activity-text">${_fAr ? 'عميل جديد:' : 'New lead:'} <b>${l.name||'Unknown'}</b>${src}</div>""")
# activity icons: flat, no coloured glow
rep("""border-radius:10px;background:${icon.bg};display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 2px 8px ${icon.bg}55">${icon.svg}</div>""",
    """border-radius:50%;background:${icon.bg};display:flex;align-items:center;justify-content:center;flex-shrink:0">${icon.svg}</div>""")
# empty workspace: the sources chart says so instead of "Loading..."
rep("  if (!rows.length) { box.hidden = true; return; }",
    "  if (!rows.length) { box.hidden = true; const lg = document.getElementById('donut-legend'); if (lg) lg.innerHTML = '<div style=\"color:var(--text2);font-size:13px\" data-en=\"No leads yet\" data-ar=\"لا يوجد عملاء بعد\">' + ((typeof currentLang !== 'undefined' && currentLang === 'ar') ? 'لا يوجد عملاء بعد' : 'No leads yet') + '</div>'; const dn = document.getElementById('donut-chart'); if (dn) dn.style.background = 'var(--bg3)'; return; }")

open(out, 'w', encoding='utf-8').write(s)
print('ok', len(s))
