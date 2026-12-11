(() => {
  const C = window.APP_CONFIG;
  const F = C.FIELDS;
  const SYS = {
    STATUS: 'สถานะ', GROUP: 'รหัสหนังสือ', NO: 'เลขที่หนังสือ', ISSUED: 'วันที่ออกหนังสือ', FILE: 'ไฟล์ที่ลงนาม', SENT: 'วันที่ส่งอีเมล',
    SEND_NO: 'เลขที่หนังสือส่งตัว', SEND_ISSUED: 'วันที่ออกหนังสือส่งตัว', ROUND: 'รอบ',
  };
  const L = C.LETTER || {};
  const STATUSES = ['ใหม่', 'รอลงนาม', 'ลงนามแล้ว', 'ส่งแล้ว'];

  const state = {
    key: localStorage.getItem('apiKey') || '',
    rows: [],
    view: 'home',             // หน้าที่เปิดอยู่ (ดู HOME, VIEWS และ SETTING_VIEWS)
    tab: 'todo',
    q: '',
    filter: { type: '', program: '', round: '' },
    selected: new Map(),      // ตัวตนคำขอ → ref
    previewGroups: [],        // หนังสือที่เปิดดูอยู่: [{ key, refs }]
    previewMode: 'request',   // 'request' = หนังสือขอความอนุเคราะห์, 'sendoff' = หนังสือขอส่งตัว
    previewSeq: 0,
    uploadRefs: [],
    uploadMode: 'upload',
    pending: new Map(),       // ตัวตนคำขอ → งานที่กำลังทำอยู่เบื้องหลัง
    loaded: false,            // มีรายการให้แสดงแล้ว (จากเครื่องหรือเซิร์ฟเวอร์)
    syncedAt: 0,
    writing: 0,               // จำนวนคำสั่งที่เขียนลงชีทซึ่งยังไม่เสร็จ
    epoch: 0,                 // เพิ่มทุกครั้งที่เขียนเสร็จ ใช้ทิ้งรายการที่ดึงมาก่อนหน้านั้น
    session: 0,               // เพิ่มเมื่อออกจากระบบ ใช้ทิ้งคำตอบที่มาช้า
  };
  const CACHE = 'rowsCache';
  const CHANGED = 'ข้อมูลในชีทเปลี่ยนไปแล้ว ระบบดึงรายการล่าสุดให้ ตรวจดูแล้วลองอีกครั้ง';

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const get = (r, f) => r[F[f]] ?? (f === 'timestamp' ? r['Timestamp'] ?? '' : '');

  /* ---------- ตัวตนของคำขอ ---------- */
  // เลขแถวในชีทเลื่อนได้เมื่อมีคนลบแถว จึงจำคำขอด้วยเวลาที่ส่ง + รหัสนักศึกษา (ต้องตรงกับ rowId_ ใน Code.gs)
  const idOf = r => `${get(r, 'timestamp')}|${String(get(r, 'studentId')).trim()}`;
  const refOf = r => ({ row: r._row, id: idOf(r) });
  const idsOf = rows => Object.fromEntries(rows.map(r => [r._row, idOf(r)]));
  function find(ref) {
    const at = byRow(ref.row);
    if (at && idOf(at) === ref.id) return at;
    const same = state.rows.filter(r => idOf(r) === ref.id);
    return same.length === 1 ? same[0] : null;
  }

  /* ---------- API ---------- */
  async function api(action, data = {}) {
    // ใช้ text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight (Apps Script ไม่รองรับ OPTIONS)
    const res = await fetch(C.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, key: state.key, ...data }),
      signal: action === 'list' ? AbortSignal.timeout(60000) : undefined,
    });
    const j = await res.json();
    if (!j.ok) {
      if (j.error === 'UNAUTHORIZED') { logout(); throw new Error('รหัสเข้าใช้งานไม่ถูกต้อง'); }
      throw new Error(j.error === 'ROW_CHANGED' ? CHANGED : j.error);
    }
    return j;
  }

  const errText = e => (e.message === 'Failed to fetch' ? 'เชื่อมต่อระบบไม่ได้ ตรวจอินเทอร์เน็ต'
    : e.name === 'TimeoutError' ? 'Apps Script ไม่ตอบภายใน 60 วินาที'
      : e.name === 'SyntaxError' ? 'Apps Script ตอบกลับผิดรูปแบบ ตรวจการ Deploy'
        : e.message);

  // วงหมุนเต็มจอ ใช้เฉพาะตอนเข้าสู่ระบบ
  async function busy(fn) {
    $('loading').classList.remove('hidden');
    try { return await fn(); }
    finally { $('loading').classList.add('hidden'); }
  }

  // คำสั่งที่เขียนลงชีททำทีละรายการตามลำดับ ผู้ใช้กดงานถัดไปต่อได้เลย
  let chain = Promise.resolve();
  function queue(task) {
    const session = state.session;
    state.writing++;
    const run = chain.then(() => {
      if (session !== state.session) throw new Error('ออกจากระบบแล้ว');
      return task();
    });
    chain = run.catch(() => {});
    return run.finally(() => {
      state.epoch++;
      if (!--state.writing) sync().catch(() => {});
    });
  }

  // ทำงานเบื้องหลังกับคำขอที่ระบุ: ล็อกเฉพาะแถวนั้น ส่วนอื่นของหน้าใช้ต่อได้
  function act(refs, label, task) {
    refs.forEach(x => state.pending.set(x.id, label));
    render();
    return queue(() => {
      const rows = refs.map(find);
      if (rows.some(r => !r)) throw new Error(CHANGED);
      return task(rows, idsOf(rows));
    }).finally(() => {
      refs.forEach(x => state.pending.delete(x.id));
      render();
    });
  }

  function toast(msg, isErr) {
    const t = $('toast');
    t.textContent = msg;
    t.className = 'toast' + (isErr ? ' err' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.add('hidden'), isErr ? 8000 : 4000);
  }

  function saveCache() {
    if (!state.key) return;
    try { localStorage.setItem(CACHE, JSON.stringify({ at: state.syncedAt, rows: state.rows })); } catch (_) {}
  }
  function readCache() {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
      if (c && Array.isArray(c.rows)) { state.rows = c.rows; state.syncedAt = c.at || 0; state.loaded = true; }
    } catch (_) {}
  }

  function syncStatus(failed) {
    const at = state.syncedAt ? new Date(state.syncedAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) : '';
    const el = $('sync-status');
    el.textContent = failed
      ? 'อัปเดตไม่สำเร็จ: ' + failed + (at ? ` · ข้อมูลเมื่อ ${at} น.` : '')
      : at ? `อัปเดตเมื่อ ${at} น.` : '';
    el.classList.toggle('err', !!failed);
  }

  function applyRows(rows) {
    const known = state.loaded ? new Set(state.rows.map(idOf)) : null;
    const changed = !state.loaded || JSON.stringify(rows) !== JSON.stringify(state.rows);
    state.rows = rows;
    state.loaded = true;
    state.syncedAt = Date.now();
    saveCache();
    syncStatus();
    if (!changed) return;   // ไม่วาดตารางใหม่ถ้าไม่มีอะไรเปลี่ยน
    state.selected.forEach((ref, id) => {
      const r = find(ref);
      if (r) ref.row = r._row; else state.selected.delete(id);
    });
    render();
    const added = known ? rows.filter(r => r[SYS.STATUS] === 'ใหม่' && !known.has(idOf(r))).length : 0;
    if (added && $('toast').classList.contains('hidden')) toast(`มีคำขอใหม่ ${added} รายการ`);
  }

  function mergeRows(updated) {
    updated.forEach(u => {
      const i = state.rows.findIndex(r => r._row === u._row);
      if (i >= 0) state.rows[i] = u;
    });
    saveCache();
    render();
  }

  // ดึงรายการล่าสุดแบบเงียบๆ (เรียกซ้อนกันได้ จะยิงจริงครั้งเดียว)
  let syncing = null;
  function sync() {
    if (!state.key) return Promise.resolve();
    if (!syncing) {
      syncing = (async () => {
        const session = state.session;
        try {
          while (!state.writing) {   // ถ้ากำลังเขียนอยู่ คิวจะเรียก sync ให้เองเมื่อเสร็จ
            const epoch = state.epoch;
            const j = await api('list');
            if (session !== state.session) return;
            if (epoch !== state.epoch) continue;
            applyRows(j.rows);
            return;
          }
        } catch (e) {
          if (session === state.session) syncStatus(errText(e));
          throw e;
        }
      })().finally(() => { syncing = null; });
    }
    return syncing;
  }

  /* ---------- วันที่ภาษาไทย ---------- */
  function thaiDate(v) {
    if (!v) return '';
    const d = new Date(v);
    if (isNaN(d)) return String(v);
    return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  function shortDate(v) {
    const d = new Date(v);
    return isNaN(d) ? esc(v) : d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
  }

  /* ---------- หมวดหมู่และหน้ารายการ ---------- */
  const st = r => r[SYS.STATUS];
  const VIEWS = {
    request: {
      label: 'หนังสือขอความอนุเคราะห์', icon: 'file', bulk: ['print'],
      desc: 'ขั้นที่ 1: ตรวจคำขอแล้วพิมพ์เสนอลงนาม ติ๊กหลายคนที่ไปที่เดียวกันเพื่อออกเป็นฉบับเดียว',
      tabs: [
        { id: 'todo', label: 'รอออกหนังสือ', has: r => st(r) === 'ใหม่', main: 'preview' },
        { id: 'done', label: 'ออกแล้ว', has: r => st(r) !== 'ใหม่', main: 'preview' },
      ],
    },
    sign: {
      label: 'ลงนามและส่งอีเมล', icon: 'pen', bulk: [],
      desc: 'ขั้นที่ 2: อัปโหลดฉบับที่ผู้บริหารลงนาม แล้วส่งให้บริษัทและนักศึกษา',
      tabs: [
        { id: 'wait', label: 'รอลงนาม', has: r => st(r) === 'รอลงนาม', main: 'upload' },
        { id: 'signed', label: 'ลงนามแล้ว รอส่ง', has: r => st(r) === 'ลงนามแล้ว', main: 'send' },
        { id: 'sent', label: 'ส่งแล้ว', has: r => st(r) === 'ส่งแล้ว', main: 'file' },
      ],
    },
    sendoff: {
      label: 'หนังสือส่งตัว', icon: 'send', bulk: ['sendoff'],
      desc: 'ขั้นที่ 3: พิมพ์เมื่อบริษัทตอบรับแล้ว',
      tabs: [
        { id: 'todo', label: 'ยังไม่ออก', has: r => r[SYS.GROUP] && !r[SYS.SEND_ISSUED], main: 'sendoff' },
        { id: 'done', label: 'ออกแล้ว', has: r => r[SYS.SEND_ISSUED], main: 'sendoff' },
      ],
    },
    list: {
      label: 'รายชื่อนักศึกษา', icon: 'users', bulk: ['print', 'sendoff'],
      desc: 'คำขอทั้งหมด ค้นหาและกรองได้ ปุ่มในแต่ละแถวคือขั้นตอนถัดไปของคนนั้น',
      tabs: [{ id: 'all', label: 'ทั้งหมด', has: () => true }],
    },
  };
  const typed = new Set();   // หน้าต่างที่มีข้อความพิมพ์ค้างอยู่
  const SETTING_VIEWS = {
    intern: { label: 'แบบฝึกงาน', icon: 'layout', desc: 'ข้อความในเอกสารของนักศึกษาฝึกงาน' },
    coop: { label: 'แบบสหกิจศึกษา', icon: 'layout', desc: 'ข้อความในเอกสารของนักศึกษาสหกิจศึกษา' },
    mail: { label: 'อีเมลถึงบริษัท', icon: 'mail', desc: 'อีเมลที่ส่งพร้อมหนังสือฉบับลงนาม' },
    office: { label: 'ผู้ลงนามและหน่วยงาน', icon: 'building', desc: 'ข้อมูลที่ใช้ร่วมกันทุกเอกสาร' },
    programs: { label: 'หลักสูตรและประเภท', icon: 'cap', desc: 'ข้อมูลที่ใช้ร่วมกันทุกเอกสาร' },
  };
  const HOME = { label: 'หน้าหลัก', icon: 'home', desc: '' };
  const NAV = [
    ['', ['home']],
    ['ออกเอกสาร', ['request', 'sign', 'sendoff']],
    ['ค้นหา', ['list']],
    ['แก้ข้อความในแบบฟอร์ม', ['intern', 'coop', 'mail']],
    ['ข้อมูลกลาง', ['office', 'programs']],
  ];

  const curTab = () => VIEWS[state.view].tabs.find(t => t.id === state.tab) || VIEWS[state.view].tabs[0];

  function go(view, tab) {
    if (SETTING_VIEWS[state.view] && view !== state.view && !settingsPage.leave()) return;
    const same = view === state.view;
    state.view = view;
    state.tab = tab || (VIEWS[view] ? VIEWS[view].tabs[0].id : '');
    state.selected.clear();
    closeMenu();
    const info = view === 'home' ? HOME : VIEWS[view] || SETTING_VIEWS[view];
    $('view-home').classList.toggle('hidden', view !== 'home');
    document.querySelector('.view-head').classList.toggle('hidden', view === 'home');   // หน้าหลักมีหัวเรื่องของตัวเอง
    $('view-title').textContent = info.label;
    $('view-desc').textContent = info.desc;
    $('view-list').classList.toggle('hidden', !VIEWS[view]);
    $('view-settings').classList.toggle('hidden', !SETTING_VIEWS[view]);
    history.replaceState(null, '', `#${view}`);   // รีเฟรชแล้วกลับมาหน้าเดิม
    render();
    if (SETTING_VIEWS[view] && !same) openSettings(view);
    window.scrollTo(0, 0);
  }

  function renderNav() {
    const count = id => (id === 'list' ? state.rows.length
      : id === 'sign' ? state.rows.filter(r => st(r) === 'รอลงนาม' || st(r) === 'ลงนามแล้ว').length
        : state.rows.filter(VIEWS[id].tabs[0].has).length);
    $('nav').innerHTML = NAV.map(([title, ids]) => `<div class="nav-group">${title ? `<span class="nav-title">${title}</span>` : ''}${ids.map(id => {
      const v = id === 'home' ? HOME : VIEWS[id] || SETTING_VIEWS[id];
      const n = VIEWS[id] ? count(id) : 0;
      return `<button class="nav-item ${id === state.view ? 'active' : ''}" data-view="${id}" ${id === state.view ? 'aria-current="page"' : ''}>
        ${window.Icon(v.icon)}<span class="nav-label">${v.label}</span>${n ? `<span class="count">${n}</span>` : ''}</button>`;
    }).join('')}</div>`).join('');
  }

  function filtered() {
    const q = state.q.trim().toLowerCase();
    const f = state.filter;
    const has = curTab().has;
    return state.rows
      .filter(r => has(r))
      .filter(r => !f.type || String(get(r, 'type')) === f.type)
      .filter(r => !f.program || String(get(r, 'program')) === f.program)
      .filter(r => state.view !== 'list' || !f.round || String(r[SYS.ROUND] ?? '') === f.round)
      .filter(r => !q || [get(r, 'name'), get(r, 'studentId'), get(r, 'companyName'), r[SYS.NO]]
        .some(v => String(v).toLowerCase().includes(q)))
      .sort((a, b) => b._row - a._row);
  }

  // ตัวกรองสร้างจากค่าที่มีอยู่จริงในรายการ
  function renderFilter(id, key, all, valueOf) {
    const values = [...new Set(state.rows.map(r => String(valueOf(r) ?? '')).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'));
    if (state.filter[key] && !values.includes(state.filter[key])) values.push(state.filter[key]);
    $(id).innerHTML = `<option value="">${all}</option>` +
      values.map(v => `<option ${v === state.filter[key] ? 'selected' : ''}>${esc(v)}</option>`).join('');
  }

  // ทุกคำสั่งที่ทำได้กับคำขอแถวนี้
  function actionsFor(r) {
    const s = st(r);
    const issued = s !== 'ใหม่';
    return [
      { act: 'preview', label: issued ? 'พิมพ์หนังสือขอความอนุเคราะห์ซ้ำ' : 'ตรวจและพิมพ์หนังสือ', short: issued ? 'พิมพ์ซ้ำ' : 'ตรวจและพิมพ์' },
      issued && { act: 'upload', label: r[SYS.FILE] ? 'อัปโหลดฉบับลงนามใหม่' : 'อัปโหลดฉบับลงนาม', short: 'อัปโหลดฉบับลงนาม' },
      (s === 'ลงนามแล้ว' || s === 'ส่งแล้ว') && { act: 'send', label: s === 'ส่งแล้ว' ? 'ส่งอีเมลซ้ำ' : 'ส่งอีเมล', short: s === 'ส่งแล้ว' ? 'ส่งซ้ำ' : 'ส่งอีเมล' },
      r[SYS.FILE] && { act: 'file', label: 'เปิดไฟล์ฉบับลงนาม', short: 'เปิดไฟล์', href: r[SYS.FILE] },
      issued && { act: 'sendoff', label: r[SYS.SEND_ISSUED] ? 'พิมพ์หนังสือส่งตัวซ้ำ' : 'พิมพ์หนังสือส่งตัว', short: r[SYS.SEND_ISSUED] ? 'พิมพ์ส่งตัวซ้ำ' : 'หนังสือส่งตัว' },
      { act: 'edit', label: 'แก้ไขข้อมูลคำขอ', short: 'แก้ไข' },
      !issued && !r[SYS.GROUP] && { act: 'delete', label: 'ลบคำขอ', short: 'ลบ', danger: true },
    ].filter(Boolean);
  }

  const NEXT = { 'ใหม่': 'preview', 'รอลงนาม': 'upload', 'ลงนามแล้ว': 'send', 'ส่งแล้ว': 'sendoff' };

  function mainButton(r, off) {
    const wanted = curTab().main || NEXT[st(r)] || 'edit';
    const a = actionsFor(r).find(x => x.act === wanted) || actionsFor(r).find(x => x.act === 'edit');
    return a.href
      ? `<a class="btn sm" href="${esc(a.href)}" target="_blank" rel="noopener">${a.short}</a>`
      : `<button class="btn sm primary" data-act="${a.act}" data-row="${r._row}" ${off}>${a.short}</button>`;
  }

  function render() {
    renderNav();
    if (state.view === 'home') return homePage.render(state.rows, state.loaded);
    if (!VIEWS[state.view]) return;
    closeMenu();
    const view = VIEWS[state.view];
    const tab = curTab();
    $('tabs').innerHTML = view.tabs.length > 1 ? view.tabs.map(t =>
      `<button class="tab ${t === tab ? 'active' : ''}" data-tab="${t.id}">${t.label}
        <span class="count">${state.rows.filter(t.has).length}</span></button>`).join('') : '';
    renderFilter('f-type', 'type', 'ทุกประเภท', r => get(r, 'type'));
    renderFilter('f-program', 'program', 'ทุกหลักสูตร', r => get(r, 'program'));
    renderFilter('f-round', 'round', 'ทุกรอบ', r => r[SYS.ROUND]);
    $('f-round').classList.toggle('hidden', state.view !== 'list');

    const groupSize = {};
    state.rows.forEach(r => { const g = r[SYS.GROUP]; if (g) groupSize[g] = (groupSize[g] || 0) + 1; });

    const list = filtered();
    const pick = view.bulk.length > 0;
    $('thead').innerHTML = `<tr>
      ${pick ? `<th class="col-check"><input id="check-all" type="checkbox" title="เลือกทั้งหมด" ${list.length && list.every(r => state.selected.has(idOf(r))) ? 'checked' : ''}></th>` : ''}
      <th>นักศึกษา</th><th>บริษัท / หน่วยงาน</th><th>ประเภท</th><th>วันที่ส่งคำขอ</th><th>เลขที่หนังสือ</th><th>สถานะ</th><th></th></tr>`;

    const peers = {};
    if (L.groupByCompany) state.rows.filter(r => st(r) === 'ใหม่' && !r[SYS.GROUP]).forEach(r => {
      (peers[newKey(r)] = peers[newKey(r)] || []).push(r);
    });

    $('rows').innerHTML = list.map(r => {
      const s = st(r);
      const gs = groupSize[r[SYS.GROUP]] || 0;
      const mates = view.bulk.includes('print') && s === 'ใหม่' && !r[SYS.GROUP] ? (peers[newKey(r)] || []) : [];
      const together = mates.length < 2 ? ''
        : mates.every(x => state.selected.has(idOf(x))) ? `<br><span class="together">${window.Icon('check')} เลือกครบ ${mates.length} คน ออกเป็นฉบับเดียว</span>`
          : `<br><button class="link" data-mates="${r._row}">ไปที่เดียวกัน ${mates.length} คน · เลือกทั้งกลุ่ม</button>`;
      const working = state.pending.get(idOf(r));
      const off = working ? 'disabled' : '';
      return `<tr>
        ${pick ? `<td class="col-check"><input type="checkbox" data-sel="${r._row}" aria-label="เลือก ${esc(get(r, 'name'))}" ${state.selected.has(idOf(r)) ? 'checked' : ''}></td>` : ''}
        <td><b>${esc(get(r, 'title'))}${esc(get(r, 'name'))}</b><br><span class="muted">${esc(get(r, 'studentId'))}</span></td>
        <td>${esc(get(r, 'companyName'))}${gs > 1 ? `<br><span class="muted">หนังสือร่วม ${gs} คน</span>` : ''}${together}</td>
        <td>${esc(get(r, 'type'))}<br><span class="muted">${esc(get(r, 'program'))}</span></td>
        <td class="nowrap">${shortDate(get(r, 'timestamp'))}</td>
        <td class="nowrap">${esc(r[SYS.NO])}</td>
        <td><span class="badge s${STATUSES.indexOf(s)}">${esc(s)}</span>${r[SYS.SEND_ISSUED] ? '<br><span class="muted">ออกหนังสือส่งตัวแล้ว</span>' : ''}${working ? `<br><span class="working">${working}…</span>` : ''}</td>
        <td class="actions">${mainButton(r, off)}
          <button class="btn sm ghost" data-menu="${r._row}" aria-haspopup="menu" aria-label="คำสั่งอื่น" ${off}>${window.Icon('more')}</button></td>
      </tr>`;
    }).join('');
    $('empty').classList.toggle('hidden', list.length > 0);
    const narrowed = state.q.trim() || state.filter.type || state.filter.program || (state.view === 'list' && state.filter.round);
    $('empty').innerHTML = !state.loaded ? 'กำลังโหลดรายการ…'
      : narrowed ? 'ไม่พบรายการที่ตรงกับคำค้นหรือตัวกรอง<br><button class="btn sm" data-clear>ล้างคำค้นและตัวกรอง</button>'
        : 'ไม่มีรายการในหมวดนี้';

    $('bulkbar').classList.toggle('hidden', !pick || state.selected.size === 0);
    $('bulk-count').textContent = `เลือกแล้ว ${state.selected.size} รายการ`;
    $('btn-bulk-print').classList.toggle('hidden', !view.bulk.includes('print'));
    $('btn-bulk-sendoff').classList.toggle('hidden', !view.bulk.includes('sendoff'));
    paintPrintButton();
  }

  /* ---------- เมนูคำสั่งอื่น ---------- */
  function closeMenu() { $('menu').classList.add('hidden'); }

  function openMenu(button, n) {
    const r = byRow(n);
    if (!r) return;
    const m = $('menu');
    m.innerHTML = actionsFor(r).map(a => (a.href
      ? `<a role="menuitem" href="${esc(a.href)}" target="_blank" rel="noopener">${a.label}</a>`
      : `<button role="menuitem" data-act="${a.act}" data-row="${n}" class="${a.danger ? 'danger' : ''}">${a.label}</button>`)).join('');
    m.classList.remove('hidden');
    const b = button.getBoundingClientRect();
    const below = b.bottom + 4 + m.offsetHeight <= window.innerHeight;
    m.style.top = `${Math.max(8, below ? b.bottom + 4 : b.top - 4 - m.offsetHeight)}px`;
    m.style.left = `${Math.max(8, b.right - m.offsetWidth)}px`;
    m.querySelector('[role="menuitem"]').focus({ preventScroll: true });
  }

  /* ---------- หนังสือ ---------- */
  const byRow = n => state.rows.find(r => r._row === n);
  const dateKey = v => { const d = new Date(v); return isNaN(d) ? String(v) : d.toDateString(); };
  const thDigits = s => (L.thaiDigits ? String(s).replace(/[0-9]/g, x => '๐๑๒๓๔๕๖๗๘๙'[x]) : String(s));

  // แถวทั้งหมดที่อยู่ในหนังสือฉบับเดียวกัน (ตามรหัสหนังสือที่ออกไปแล้ว)
  function sameLetter(r) {
    const g = r[SYS.GROUP];
    return g ? state.rows.filter(x => x[SYS.GROUP] === g) : [r];
  }

  const newKey = r => ['N', String(get(r, 'companyName')).trim(), get(r, 'program'), get(r, 'type'), dateKey(get(r, 'startDate')), dateKey(get(r, 'endDate'))].join('|');

  // จัดกลุ่มแถวเป็นหนังสือ: ที่ออกไปแล้วใช้กลุ่มเดิม, ที่ยังใหม่รวมตามบริษัท/หลักสูตร/ประเภท/ช่วงวันที่
  function toGroups(rowNums) {
    const rows = rowNums.map(byRow).filter(Boolean);
    const groups = new Map();
    rows.forEach(r => {
      const key = r[SYS.GROUP]
        ? 'G:' + r[SYS.GROUP]
        : L.groupByCompany
          ? newKey(r)
          : 'R:' + r._row;
      if (!groups.has(key)) groups.set(key, []);
      const g = groups.get(key);
      (r[SYS.GROUP] ? sameLetter(r) : [r]).forEach(x => { if (!g.includes(x)) g.push(x); });
    });
    return [...groups.values()];
  }

  function letterData(rows) {
    const r = rows[0];
    const type = String(get(r, 'type') || 'ฝึกงาน').trim();
    return {
      rows: rows.map(x => x._row).join(','),
      docNo: esc(r[SYS.NO]),
      issuedDate: thaiDate(r[SYS.ISSUED]),
      sendNo: esc(r[SYS.SEND_NO]),
      sendDate: thaiDate(r[SYS.SEND_ISSUED]),
      typeKey: type,
      typePhrase: esc(C.TYPE_PHRASE[type] || type),
      position: esc(get(r, 'position')),
      programKey: get(r, 'program'),
      program: esc(get(r, 'program')),
      companyName: esc(get(r, 'companyName')),
      recipientName: esc(get(r, 'recipientName')),
      recipient: esc(get(r, 'recipient')),
      companyAddress: esc(get(r, 'companyAddress')),
      startDate: thaiDate(get(r, 'startDate')),
      endDate: thaiDate(get(r, 'endDate')),
      students: rows.map(x => ({
        title: esc(get(x, 'title')), name: esc(get(x, 'name')), studentId: esc(get(x, 'studentId')), phone: esc(get(x, 'phone')),
      })),
    };
  }

  // mode: 'request' = หนังสือขอความอนุเคราะห์ + แบบตอบรับ, 'sendoff' = หนังสือขอส่งตัว + รายชื่อนักศึกษา
  function openPreview(rowNums, mode = 'request') {
    if (mode === 'sendoff') {
      rowNums = rowNums.filter(n => { const r = byRow(n); return r && r[SYS.GROUP]; });
      if (!rowNums.length) return toast('ต้องออกหนังสือขอความอนุเคราะห์ก่อน จึงพิมพ์หนังสือส่งตัวได้', true);
    }
    state.previewMode = mode;
    typed.delete('preview-modal');
    const g = toGroups(rowNums);
    state.previewGroups = g.map(rows => ({ key: rows.map(x => x._row).join(','), refs: rows.map(refOf) }));
    state.previewSeq++;
    const renderDoc = mode === 'sendoff' ? window.renderSendoff : window.renderLetter;
    $('preview').innerHTML = g.map(rows => renderDoc(letterData(rows), C)).join('');
    $('preview-env').innerHTML = g.map(rows => window.renderEnvelope(letterData(rows), C)).join('');
    document.querySelectorAll('#preview .page, #preview-env .page').forEach(p => { p.contentEditable = 'true'; });
    const people = g.reduce((n, rows) => n + rows.length, 0);
    const what = mode === 'sendoff' ? 'หนังสือส่งตัว' : 'หนังสือขอความอนุเคราะห์';
    $('preview-title').textContent = `${what} ${g.length} ฉบับ (นักศึกษา ${people} คน)`;
    $('preview-modal').classList.remove('hidden');
    paintPrintButton();
  }

  const needsIssue = rows => (state.previewMode === 'sendoff'
    ? rows.some(r => !r[SYS.SEND_ISSUED])
    : rows.some(r => !r[SYS.GROUP] || r[SYS.STATUS] === 'ใหม่'));

  function paintPrintButton() {
    if ($('preview-modal').classList.contains('hidden')) return;
    const refs = state.previewGroups.flatMap(g => g.refs);
    const working = refs.some(x => state.pending.has(x.id));
    $('btn-print').disabled = working;
    $('btn-print').innerHTML = working ? 'กำลังบันทึก…'
      : needsIssue(refs.map(find).filter(Boolean)) ? `${window.Icon('printer')} ออกหนังสือและพิมพ์` : `${window.Icon('printer')} พิมพ์`;
  }

  // ใส่เลขที่และวันที่ลงในหน้าที่แสดงอยู่ (คงข้อความที่แก้ไขไว้)
  function stampPages(selector, noCol, dateCol) {
    $('preview').querySelectorAll(selector).forEach(page => {
      const g = state.previewGroups.find(x => x.key === page.dataset.rows);
      const r = g && find(g.refs[0]);
      if (!r) return;
      if (L.printDocNo && r[noCol]) page.querySelector('.doc-no').textContent = thDigits(r[noCol]);
      if (L.printDate && r[dateCol]) page.querySelector('.doc-date').textContent = thDigits(thaiDate(r[dateCol]));
    });
  }

  async function printPreview() {
    const sendoff = state.previewMode === 'sendoff';
    const seq = state.previewSeq;
    const groups = state.previewGroups;
    const refs = groups.flatMap(g => g.refs);
    const current = refs.map(find);
    if (current.some(r => !r)) return toast(CHANGED, true);

    if (needsIssue(current)) {
      const what = sendoff ? 'หนังสือส่งตัว' : 'หนังสือ';
      try {
        await act(refs, 'กำลังออกหนังสือ', async (rows, ids) => {
          let i = 0;
          const nums = groups.map(g => g.refs.map(() => rows[i++]._row));
          const j = await api(sendoff ? 'issueSendoff' : 'issue', { groups: nums, withNumber: !!L.printDocNo, ids });
          mergeRows(j.rows);
        });
      } catch (e) {
        return toast(`ออก${what}ไม่สำเร็จ: ${errText(e)}`, true);
      }
      // ปิดตัวอย่างหรือเปิดฉบับอื่นไปแล้ว ไม่เด้งหน้าต่างพิมพ์ขึ้นมาขัด
      if (seq !== state.previewSeq || $('preview-modal').classList.contains('hidden')) {
        return toast(`บันทึกการออก${what}แล้ว ${groups.length} ฉบับ (ยังไม่ได้พิมพ์)`);
      }
      toast(`บันทึกการออก${what}แล้ว ${groups.length} ฉบับ`);
    }
    if (sendoff) stampPages('.sendoff-page', SYS.SEND_NO, SYS.SEND_ISSUED);
    else stampPages('.letter-page', SYS.NO, SYS.ISSUED);
    printHtml($('preview').innerHTML);
  }

  // ซองพิมพ์แยก เพราะขนาดกระดาษต่างจาก A4
  const pageSize = document.head.appendChild(document.createElement('style'));
  function printHtml(html, envelope) {
    $('print-root').innerHTML = html;
    $('print-root').querySelectorAll('[contenteditable]').forEach(p => p.removeAttribute('contenteditable'));
    pageSize.textContent = envelope ? '@media print { @page { size: 220mm 110mm; margin: 0; } }' : '';
    document.body.classList.add('printing');
    window.print();
  }
  window.addEventListener('afterprint', () => {
    document.body.classList.remove('printing');
    $('print-root').innerHTML = '';
    pageSize.textContent = '';
  });

  /* ---------- เพิ่ม / แก้ไขคำขอ ---------- */
  let editing = null;   // ref ของคำขอที่กำลังแก้
  let editSeq = 0;
  let editor = null;   // สร้างเมื่อเปิดครั้งแรก (และสร้างใหม่หลังแก้ตั้งค่า เพื่อให้รายชื่อหลักสูตรเป็นปัจจุบัน)
  const makeEditor = () => window.RequestForm($('editor'), {
    id: 'ed',
    preview: true,
    submitLabel: 'บันทึก',
    onSubmit: async data => {
      const ref = editing;
      const seq = editSeq;
      const closed = () => seq !== editSeq || $('edit-modal').classList.contains('hidden');
      try {
        if (ref) {
          await act([ref], 'กำลังบันทึก', async ([r], ids) => {
            const j = await api('update', { row: r._row, fields: data, ids });
            if (state.selected.delete(ref.id)) state.selected.set(idOf(j.row), refOf(j.row));
            mergeRows([j.row]);
          });
          toast('บันทึกการแก้ไขแล้ว');
        } else {
          await queue(() => api('adminAdd', { data }));
          toast('เพิ่มคำขอแล้ว');
          go('request');
        }
      } catch (e) {
        if (closed()) toast(`บันทึกไม่สำเร็จ: ${errText(e)}`, true);
        throw e;
      }
      if (!closed()) $('edit-modal').classList.add('hidden');
    },
  });

  function openEditor(n) {
    if (!editor) editor = makeEditor();
    const r = n ? byRow(n) : null;
    editing = r ? refOf(r) : null;
    editSeq++;
    typed.delete('edit-modal');
    const v = {};
    if (r) Object.keys(F).forEach(k => { v[k] = r[F[k]]; });
    editor.setValues(v, r ? { docNo: esc(r[SYS.NO] || ''), issuedDate: thaiDate(r[SYS.ISSUED]) } : {});
    $('edit-title').textContent = r ? 'แก้ไขคำขอ' : 'เพิ่มคำขอ';
    const signed = r && (r[SYS.STATUS] === 'ลงนามแล้ว' || r[SYS.STATUS] === 'ส่งแล้ว');
    $('edit-sub').textContent = !r
      ? 'กรอกแทนนักศึกษา ข้อมูลจะเข้าชีทเหมือนนักศึกษากรอกเอง'
      : signed
        ? 'หนังสือฉบับนี้ลงนามแล้ว การแก้ไขที่นี่จะไม่เปลี่ยนไฟล์ที่ลงนามไปแล้ว'
        : `${get(r, 'title')}${get(r, 'name')} (แถว ${n} ในชีท)`;
    $('edit-modal').classList.remove('hidden');
    $('edit-modal').querySelector('.edit-body').scrollTop = 0;
    requestAnimationFrame(() => editor.refresh());
  }

  /* ---------- อัปโหลด / ส่งอีเมล ---------- */
  function recipientsOf(rows) {
    const uniq = a => [...new Set(a.map(v => String(v || '').trim()).filter(Boolean))];
    return uniq(rows.map(x => get(x, 'companyEmail'))).concat(uniq(rows.map(x => get(x, 'studentEmail'))));
  }

  // หัวเรื่องและเนื้อความตามแบบ (ช่องแทนค่าต้องตรงกับ send_ ใน Code.gs)
  function mailDraft(rows) {
    const r = rows[0];
    const staff = C.STAFF || {}, org = C.ORG || {}, mail = C.MAIL || {};
    const typeKey = String(get(r, 'type') || '').trim();
    const unit = Array.isArray(staff.unit) ? staff.unit : String(staff.unit || '').split('\n');
    const vars = {
      'ประเภท': (C.TYPE_PHRASE || {})[typeKey] || typeKey || 'ฝึกงาน',
      'บริษัท': String(get(r, 'companyName')),
      'ผู้รับ': [get(r, 'recipientName'), get(r, 'recipient')].filter(Boolean).join(' ') || 'ผู้จัดการ',
      'รายชื่อนักศึกษา': rows.map(x => `${get(x, 'title')}${get(x, 'name')}`).join(', '),
      'คณะ': org.name,
      'สถาบัน': org.institution,
      'ชื่อเจ้าหน้าที่': staff.name,
      'หน่วยงานเจ้าหน้าที่': unit.filter(x => String(x).trim()).join('\n'),
      'โทรเจ้าหน้าที่': staff.phone,
      'อีเมลเจ้าหน้าที่': staff.email,
    };
    return {
      subject: window.fillText(mail.subject, vars).replace(/\s+/g, ' ').trim(),
      body: window.fillText(mail.body, vars),
    };
  }

  // ชื่อไฟล์แนบ (เหมือน shortCompany_ ใน Code.gs)
  function attachName(company, fileName) {
    const short = String(company)
      .replace(/^(บริษัท|บจก\.|ห้างหุ้นส่วนจำกัด|หจก\.)\s*/, '')
      .replace(/\s*(จำกัด\s*\(มหาชน\)|จำกัด)\s*$/, '')
      .trim() || String(company);
    const ext = (String(fileName || '').match(/\.[a-z0-9]+$/i) || [''])[0];
    return ((C.MAIL || {}).filePrefix || '') + short + ext;
  }

  let fileUrl = '';   // ลิงก์ชั่วคราวสำหรับเปิดดูไฟล์ที่เลือกก่อนส่ง
  const sendOnly = () => state.uploadMode === 'send';
  const willSend = () => sendOnly() || $('upload-send').checked;

  function paintMailMeta() {
    const rows = state.uploadRefs.map(find).filter(Boolean);
    if (!rows.length) return;
    const mail = C.MAIL || {};
    const to = recipientsOf(rows);
    const file = $('upload-file').files[0];
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl = file ? URL.createObjectURL(file) : '';
    const href = sendOnly() ? rows[0][SYS.FILE] : fileUrl;
    const open = href ? ` <a href="${esc(href)}" target="_blank" rel="noopener">เปิดดูไฟล์</a>` : '';
    const attach = !sendOnly() && !file ? '<span class="err">ยังไม่ได้เลือกไฟล์สแกน</span>'
      : ` ` + esc(attachName(get(rows[0], 'companyName'), file && file.name)) + open;
    $('mail-meta').innerHTML = [
      ['จาก', esc(mail.senderName)],
      ['ถึง', to.length ? to.map(esc).join('<br>') : '<span class="err">ไม่พบอีเมลบริษัทหรือนักศึกษา</span>'],
      mail.cc && ['สำเนา', esc(mail.cc)],
      ['ไฟล์แนบ', attach],
    ].filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  }

  // กางช่องตรวจอีเมลเมื่อเลือกส่ง และให้กดส่งได้หลังยืนยันว่าตรวจแล้วเท่านั้น
  function paintUpload() {
    const send = willSend();
    const rows = state.uploadRefs.map(find).filter(Boolean);
    const to = recipientsOf(rows);
    $('upload-form').classList.toggle('with-mail', send);
    $('mail-panel').classList.toggle('hidden', !send);
    $('mail-ok-wrap').classList.toggle('hidden', !send);
    $('upload-send-hint').textContent = send
      ? 'ตรวจอีเมลในช่องด้านข้าง แล้วติ๊กยืนยันด้านล่าง'
      : 'ยังไม่ได้เลือก ระบบจะอัปโหลดอย่างเดียว ไม่ส่งอีเมล';
    $('upload-recipients').textContent = send ? ''
      : to.length ? `ส่งถึง: ${to.join(', ')}` : 'ไม่พบอีเมลบริษัทหรือนักศึกษา';
    const hasFile = sendOnly() || $('upload-file').files.length;
    const ready = !send || (hasFile && $('mail-ok').checked && to.length &&$('mail-subject').value.trim() && $('mail-body').value.trim());
    const b = $('btn-upload');
    b.disabled = !ready;
    b.classList.toggle('sending', send);
    b.innerHTML = (send ? window.Icon('send') : '') + (sendOnly() ? ' ส่งอีเมล' : send ? ' อัปโหลดและส่งอีเมล' : 'อัปโหลด');
  }

  function fillMail() {
    const rows = state.uploadRefs.map(find).filter(Boolean);
    if (!rows.length) return;
    const draft = mailDraft(rows);
    if ($('mail-subject').value !== draft.subject || $('mail-body').value !== draft.body) $('mail-ok').checked = false;
    $('mail-subject').value = draft.subject;
    $('mail-body').value = draft.body;
    typed.delete('upload-modal');
    paintMailMeta();
    paintUpload();
  }

  // mode: 'upload' = อัปโหลดฉบับลงนาม (เลือกส่งอีเมลต่อได้), 'send' = ส่งไฟล์ที่อัปโหลดไว้แล้ว
  function openUpload(n, mode = 'upload') {
    const rows = sameLetter(byRow(n));
    const refs = rows.map(refOf);
    state.uploadRefs = refs;
    state.uploadMode = mode;
    $('upload-form').reset();
    $('upload-title').textContent = sendOnly() ? 'ส่งอีเมลหนังสือที่ลงนามแล้ว' : 'อัปโหลดฉบับที่ลงนามแล้ว';
    $('upload-file-wrap').classList.toggle('hidden', sendOnly());
    $('upload-send-wrap').classList.toggle('hidden', sendOnly());
    $('upload-file').required = !sendOnly();
    $('upload-info').innerHTML = `<b>${esc(get(rows[0], 'companyName'))}</b><br>` +
      rows.map(x => `${esc(get(x, 'title'))}${esc(get(x, 'name'))}`).join('<br>');
    fillMail();
    $('upload-modal').classList.remove('hidden');
    // ดึงแบบอีเมลล่าสุด ถ้ายังไม่ได้เริ่มแก้ข้อความ
    window.AppSettings.load().then(() => {
      if (state.uploadRefs === refs && !typed.has('upload-modal')) fillMail();
    });
  }

  const readBase64 = file => new Promise((ok, fail) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).split(',')[1]);
    fr.onerror = fail;
    fr.readAsDataURL(file);
  });

  async function submitUpload(e) {
    e.preventDefault();
    const file = sendOnly() ? null : $('upload-file').files[0];
    if (!sendOnly() && !file) return;
    if (file && file.size > 20 * 1024 * 1024) return toast('ไฟล์ใหญ่เกิน 20 MB', true);
    const send = willSend();
    if (send && !$('mail-ok').checked) return;
    const mail = { subject: $('mail-subject').value.trim(), body: $('mail-body').value };
    const refs = state.uploadRefs;
    const first = find(refs[0]);
    const company = first ? get(first, 'companyName') : '';
    const what = !file ? 'ส่งอีเมล' : send ? 'อัปโหลดและส่งอีเมล' : 'อัปโหลด';
    let uploaded = false;
    typed.delete('upload-modal');
    $('upload-modal').classList.add('hidden');
    try {
      await act(refs, `กำลัง${what}`, async (rows, ids) => {
        if (file) {
          const j = await api('upload', {
            row: rows[0]._row, fileName: file.name, mimeType: file.type, data: await readBase64(file), send: false, ids,
          });
          mergeRows(j.rows);
          uploaded = true;
        }
        // ใช้คำสั่งแยก: ถ้า Apps Script ยังเป็นรุ่นเก่าจะแจ้งผิดพลาด ไม่ส่งข้อความเดิมออกไปแทนข้อความที่ตรวจแล้ว
        if (send) {
          const j = await api('sendReviewed', { row: rows[0]._row, mail, ids });
          mergeRows(j.rows);
        }
      });
      toast(`${what}เรียบร้อย: ${company}`);
    } catch (err) {
      const why = /sendReviewed/.test(err.message) ? 'ต้อง Deploy Apps Script เวอร์ชันใหม่ก่อน' : errText(err);
      toast(uploaded && send ? `อัปโหลดของ ${company} แล้ว แต่ส่งอีเมลไม่สำเร็จ: ${why}`
        : `${what}ของ ${company} ไม่สำเร็จ: ${why}`, true);
    }
  }

  // ลบคำขอที่ยังไม่ออกหนังสือ เพื่อให้นักศึกษากรอกใหม่ได้
  async function deleteRequest(n) {
    const r = byRow(n);
    if (!r) return;
    const ref = refOf(r);
    const who = `${get(r, 'title')}${get(r, 'name')}`;
    if (!confirm(`ลบคำขอของ ${who} (${get(r, 'studentId')}) ?\nนักศึกษาจะกรอกคำขอใหม่ได้ ลบแล้วกู้คืนไม่ได้`)) return;
    try {
      await act([ref], 'กำลังลบ', async ([row], ids) => {
        const gone = row._row;
        await api('delete', { row: gone, ids });
        // ชีทเลื่อนแถวด้านล่างขึ้น ปรับเลขแถวในหน้าให้ตรงกันทันที
        state.rows = state.rows.filter(x => x._row !== gone).map(x => (x._row > gone ? { ...x, _row: x._row - 1 } : x));
        state.selected.delete(ref.id);
        state.selected.forEach(s => { if (s.row > gone) s.row--; });
        saveCache();
      });
      toast('ลบคำขอแล้ว นักศึกษากรอกใหม่ได้');
    } catch (e) {
      toast(`ลบคำขอของ ${who} ไม่สำเร็จ: ${errText(e)}`, true);
    }
  }

  const homePage = window.HomePage($('view-home'), go);

  /* ---------- แบบฟอร์มและข้อมูลกลาง ---------- */
  const settingsPage = window.SettingsPage($('view-settings'), {
    toast,
    save: async settings => {
      try { return (await api('saveSettings', { settings })).settings; }
      catch (e) { toast(errText(e), true); throw e; }
    },
    onSaved: () => { editor = null; },
  });

  // เปิดด้วยค่าที่จำไว้ทันที แล้ววาดใหม่ถ้าค่าบนเซิร์ฟเวอร์ต่างออกไป (และยังไม่ได้เริ่มแก้)
  function openSettings(view) {
    settingsPage.show(view);
    const before = JSON.stringify(window.AppSettings.current());
    window.AppSettings.load().then(() => {
      if (state.view === view && JSON.stringify(window.AppSettings.current()) !== before) settingsPage.refresh();
    });
  }

  /* ---------- เข้าสู่ระบบ ---------- */
  function showApp(on) {
    $('login').classList.toggle('hidden', on);
    $('app').classList.toggle('hidden', !on);
  }
  function logout() {
    state.session++;
    state.key = '';
    localStorage.removeItem('apiKey');
    localStorage.removeItem(CACHE);   // ข้อมูลนักศึกษาที่จำไว้ในเครื่อง
    state.rows = [];
    state.loaded = false;
    state.syncedAt = 0;
    state.selected.clear();
    state.pending.clear();
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    syncStatus();
    settingsPage.discard();
    state.view = 'home';
    state.q = '';
    $('search').value = '';
    state.filter = { type: '', program: '', round: '' };
    go('home');
    showApp(false);
  }

  $('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    state.key = $('login-key').value.trim();
    $('login-err').textContent = '';
    try {
      const j = await busy(() => api('list'));
      localStorage.setItem('apiKey', state.key);
      showApp(true);
      applyRows(j.rows);
      go('home');
    } catch (err) {
      $('login-err').textContent = errText(err);
    }
  });

  /* ---------- เหตุการณ์ ---------- */
  $('btn-logout').onclick = () => {
    if (settingsPage.isDirty() && !confirm('ยังไม่ได้บันทึกการแก้ไข ออกจากระบบโดยไม่บันทึก?')) return;
    logout();
  };
  $('btn-refresh').onclick = async e => {
    const b = e.currentTarget;
    b.disabled = true;
    b.textContent = 'กำลังโหลด…';
    try { await sync(); }
    catch (err) { toast(errText(err), true); }
    finally { b.disabled = false; b.innerHTML = ` โหลดข้อมูลใหม่`; }
  };
  $('btn-add').onclick = () => openEditor(null);
  $('nav').onclick = e => {
    const b = e.target.closest('[data-view]');
    if (b) go(b.dataset.view);
  };
  $('search').oninput = e => { state.q = e.target.value; render(); };
  ['type', 'program', 'round'].forEach(k => {
    $(`f-${k}`).onchange = e => { state.filter[k] = e.target.value; state.selected.clear(); render(); };
  });
  $('tabs').onclick = e => {
    const b = e.target.closest('[data-tab]');
    if (b) go(state.view, b.dataset.tab);
  };
  function select(r, on) {
    if (on) state.selected.set(idOf(r), refOf(r));
    else state.selected.delete(idOf(r));
  }
  const selectedRows = () => [...state.selected.values()].map(find).filter(Boolean).map(r => r._row).sort((a, b) => a - b);
  $('rows').addEventListener('change', e => {
    const n = Number(e.target.dataset.sel);
    if (!n) return;
    select(byRow(n), e.target.checked);
    render();
  });
  $('thead').addEventListener('change', e => {
    if (e.target.id !== 'check-all') return;
    filtered().forEach(r => select(r, e.target.checked));
    render();
  });
  function runAction(b) {
    const n = Number(b.dataset.row);
    if (b.dataset.act === 'edit') openEditor(n);
    if (b.dataset.act === 'preview') openPreview([n]);
    if (b.dataset.act === 'sendoff') openPreview([n], 'sendoff');
    if (b.dataset.act === 'upload') openUpload(n);
    if (b.dataset.act === 'send') openUpload(n, 'send');
    if (b.dataset.act === 'delete') deleteRequest(n);
  }
  $('rows').addEventListener('click', e => {
    const mates = e.target.closest('[data-mates]');
    if (mates) {
      const key = newKey(byRow(Number(mates.dataset.mates)));
      state.rows.filter(r => st(r) === 'ใหม่' && !r[SYS.GROUP] && newKey(r) === key).forEach(r => select(r, true));
      return render();
    }
    const more = e.target.closest('[data-menu]');
    if (more) return openMenu(more, Number(more.dataset.menu));
    const b = e.target.closest('[data-act]');
    if (b) runAction(b);
  });
  $('menu').addEventListener('click', e => {
    const b = e.target.closest('[role="menuitem"]');
    if (!b) return;
    closeMenu();
    if (b.dataset.act) runAction(b);
  });
  document.addEventListener('click', e => { if (!e.target.closest('#menu, [data-menu]')) closeMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  window.addEventListener('scroll', closeMenu, true);
  window.addEventListener('resize', closeMenu);
  $('btn-bulk-print').onclick = () => openPreview(selectedRows());
  $('btn-bulk-clear').onclick = () => { state.selected.clear(); render(); };
  $('btn-bulk-sendoff').onclick = () => openPreview(selectedRows(), 'sendoff');
  $('btn-print').onclick = printPreview;
  $('btn-envelope').onclick = () => printHtml($('preview-env').innerHTML, true);
  $('upload-form').addEventListener('submit', submitUpload);
  $('upload-send').onchange = () => { $('mail-ok').checked = false; paintUpload(); };
  $('upload-file').onchange = () => { $('mail-ok').checked = false; paintMailMeta(); paintUpload(); };
  $('mail-ok').onchange = paintUpload;
  ['mail-subject', 'mail-body'].forEach(id => {
    $(id).oninput = () => { typed.add('upload-modal'); $('mail-ok').checked = false; paintUpload(); };
  });
  $('mail-subject').onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); };
  $('btn-mail-reset').onclick = fillMail;
  function closeModal(m) {
    if (typed.has(m.id) && !confirm('ข้อความที่แก้ไว้จะหายไป ปิดหน้าต่าง?')) return;
    typed.delete(m.id);
    m.classList.add('hidden');
  }
  ['edit-modal', 'preview-modal'].forEach(id => $(id).addEventListener('input', () => typed.add(id)));
  document.querySelectorAll('[data-close]').forEach(b => {
    b.onclick = () => closeModal(b.closest('.modal'));
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;   // รายการที่อยู่แนะนำใช้ Esc ของตัวเองก่อน
    const m = document.querySelector('.modal:not(.hidden)');
    if (m) closeModal(m);
  });
  $('empty').onclick = e => {
    if (!e.target.closest('[data-clear]')) return;
    state.q = '';
    $('search').value = '';
    state.filter = { type: '', program: '', round: '' };
    render();
  };

  /* ---------- เริ่มต้น ---------- */
  window.AppSettings.load(); // ใช้ค่าตั้งค่าล่าสุดในหนังสือ (ระหว่างโหลดใช้ค่าที่จำไว้ในเครื่อง)
  /* ดึงข้อมูลใหม่เงียบๆ ทุก 1 นาที และเมื่อกลับมาที่หน้านี้ (พักไว้ระหว่างเปิดหน้าต่างทำงาน) */
  const idle = () => state.key && document.visibilityState === 'visible' && !document.querySelector('.modal:not(.hidden)');
  setInterval(() => { if (idle()) sync().catch(() => {}); }, 60000);
  function comeBack() {
    if (!idle() || Date.now() - state.syncedAt < 15000) return;
    sync().catch(() => {});
    window.AppSettings.load();
  }
  document.addEventListener('visibilitychange', comeBack);
  window.addEventListener('focus', comeBack);
  window.addEventListener('online', comeBack);
  window.addEventListener('beforeunload', e => { if (state.writing || settingsPage.isDirty()) e.preventDefault(); });

  if (state.key) {
    showApp(true);
    readCache();   // แสดงรายการล่าสุดที่จำไว้ทันที แล้วดึงใหม่ตามหลัง
    syncStatus();
    const last = location.hash.slice(1);
    go(VIEWS[last] || SETTING_VIEWS[last] ? last : 'home');
    sync().catch(() => {});
  } else {
    localStorage.removeItem(CACHE);
    showApp(false);
  }
})();
