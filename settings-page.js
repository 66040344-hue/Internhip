/* หน้าแก้แบบฟอร์มและข้อมูลกลาง (เจ้าหน้าที่)
 * แต่ละหน้าแยกตามเอกสาร แก้ช่องของเอกสารนั้นเท่านั้น พร้อมตัวอย่างที่เปลี่ยนตามขณะพิมพ์
 * ช่องที่กำลังแก้จะไฮไลต์ในตัวอย่าง และกดข้อความในตัวอย่างเพื่อไปยังช่องนั้นได้
 *
 *   const page = SettingsPage(element, { save: async settings => savedSettings, toast, onSaved });
 *   page.show('intern');            เปิดหน้า (intern, coop, mail, office, programs)
 *   page.isDirty(); page.discard(); page.refresh();
 */
(() => {
  const VAR_HELP = 'ใส่ช่องแทนค่าในวงเล็บปีกกาได้ ข้อความในวงเล็บเหลี่ยม [ ] จะถูกตัดออกทั้งก้อนถ้าช่องแทนค่าข้างในว่าง';

  /* ---------- ช่องกรอกของแต่ละเอกสาร ---------- */
  const REQUEST_FIELDS = [
    { k: 'subject', label: 'เรื่อง' },
    { k: 'to', label: 'เรียน', hint: 'ใช้กับหนังสือส่งตัวด้วย' },
    { k: 'enclosures', label: 'สิ่งที่ส่งมาด้วย', type: 'lines', hint: 'บรรทัดละ 1 รายการ' },
    { k: 'opening', label: 'ย่อหน้าแรก', type: 'area', rows: 5 },
    { k: 'objectives', label: 'วัตถุประสงค์', type: 'lines', rows: 7, hint: 'บรรทัดละ 1 ข้อ ระบบใส่เลขข้อให้' },
    { k: 'request', label: 'ย่อหน้าขอความอนุเคราะห์', type: 'area', rows: 5 },
    { k: 'closing', label: 'ย่อหน้าปิด', type: 'area', rows: 4 },
    { k: 'signoff', label: 'คำลงท้าย', hint: 'ใช้กับหนังสือส่งตัวด้วย' },
    { k: 'coordinatorLabel', label: 'หัวข้อผู้ประสานงาน (มุมล่างซ้าย)', hint: 'ใช้กับหนังสือส่งตัวด้วย' },
    { k: 'coordinator', label: 'ผู้ประสานงาน (มุมล่างซ้าย)', type: 'lines', hint: 'บรรทัดละ 1 บรรทัด ว่าง = ใช้ผู้ประสานงานของหลักสูตร ใช้กับหนังสือส่งตัวด้วย' },
  ];
  const SENDOFF_FIELDS = [
    { k: 'sendSubject', label: 'เรื่อง' },
    { k: 'sendEnclosures', label: 'สิ่งที่ส่งมาด้วย', type: 'lines', hint: 'บรรทัดละ 1 รายการ ใส่ | เพื่อแยกข้อความไปคอลัมน์ขวา เช่น "รายชื่อนักศึกษา | จำนวน 1 ชุด"' },
    { k: 'sendBody', label: 'เนื้อความ', type: 'area', rows: 14, hint: 'เว้น 1 บรรทัดเพื่อขึ้นย่อหน้าใหม่' },
    { k: 'listTitle', label: 'หน้ารายชื่อนักศึกษา: หัวข้อ' },
    { k: 'listHeading', label: 'หน้ารายชื่อนักศึกษา: หัวข้อรายชื่อ' },
  ];
  const REPLY_INTERN = [
    { k: 'replyTitle', label: 'หัวข้อ' },
    { k: 'replyNote', label: 'หมายเหตุใต้หัวข้อ' },
    { k: 'replyFooter', label: 'ข้อความท้ายหน้า', type: 'area' },
  ];
  const REPLY_COOP = [
    { k: 'replyTitle', label: 'หัวข้อในกรอบ' },
    { k: 'replySubtitle', label: 'บรรทัดที่ 2 ในกรอบ' },
    { k: 'replySubject', label: 'เรื่อง' },
    { k: 'replyTo', label: 'เรียน' },
    { k: 'replyStudents', label: 'หัวข้อรายชื่อนักศึกษา', hint: 'ระบบต่อท้ายด้วย "จำนวน ... คน ตำแหน่ง ..."' },
    { k: 'replyPeriod', label: 'หัวข้อช่วงเวลา' },
    { k: 'replyAccept', label: 'ตัวเลือกตอบรับ' },
    { k: 'replyDecline', label: 'ตัวเลือกขัดข้อง' },
    { k: 'replyFooter', label: 'ข้อความท้ายหน้า', type: 'area' },
  ];

  const letterTabs = (key, style, reply) => [
    { id: 'request', label: 'หนังสือขอความอนุเคราะห์', key, style, doc: 'request', vars: 'letter', fields: REQUEST_FIELDS },
    { id: 'reply', label: 'แบบตอบรับ', key, style, doc: 'reply', vars: 'letter', fields: reply },
    { id: 'sendoff', label: 'หนังสือส่งตัว', key, style, doc: 'sendoff', vars: 'letter', fields: SENDOFF_FIELDS,
      note: 'ช่อง "เรียน" คำลงท้าย และผู้ประสานงาน แก้ที่แท็บหนังสือขอความอนุเคราะห์' },
  ];

  const PAGES = {
    intern: letterTabs('TEXT', 'intern', REPLY_INTERN),
    coop: letterTabs('TEXT_COOP', 'coop', REPLY_COOP),
    mail: [
      {
        id: 'mail', label: 'อีเมลที่ส่งถึงบริษัท', key: 'MAIL', doc: 'mail', vars: 'mail',
        fields: [
          { k: 'senderName', label: 'ชื่อผู้ส่ง' },
          { k: 'subject', label: 'หัวเรื่องอีเมล' },
          { k: 'body', label: 'เนื้อความ', type: 'area', rows: 12, hint: 'เว้น 1 บรรทัดเพื่อขึ้นย่อหน้าใหม่' },
          { k: 'filePrefix', label: 'คำนำหน้าชื่อไฟล์แนบ', hint: 'ต่อด้วยชื่อบริษัท เช่น ไฟล์ "อนุ " + ชื่อบริษัท', keepSpace: true },
          { k: 'cc', label: 'สำเนาถึง (อีเมล)', hint: 'ว่างได้ ถ้ามีหลายอีเมลคั่นด้วยจุลภาค' },
        ],
      },
    ],
    office: [
      {
        id: 'signer', label: 'ผู้ลงนาม', key: 'SIGNER', doc: 'request', note: 'พิมพ์ใต้ลายเซ็นท้ายหนังสือทุกแบบ',
        fields: [
          { k: 'name', label: 'ชื่อผู้ลงนาม', hint: 'พิมพ์ตามที่ให้ปรากฏในหนังสือ รวมวงเล็บและคำนำหน้า' },
          { k: 'position', label: 'ตำแหน่ง', type: 'lines', hint: 'บรรทัดละ 1 ตำแหน่ง เช่น กรณีรักษาราชการแทน' },
        ],
      },
      {
        id: 'org', label: 'หน่วยงานผู้ออกหนังสือ', key: 'ORG', doc: 'request', note: 'หัวหนังสือทุกแบบ',
        fields: [
          { k: 'name', label: 'ชื่อคณะ / หน่วยงาน' },
          { k: 'institution', label: 'ชื่อสถาบัน' },
          { k: 'addressLines', label: 'ที่อยู่หัวหนังสือ', type: 'lines', hint: 'บรรทัดละ 1 บรรทัด ตามที่พิมพ์มุมขวาบน' },
          { k: 'docPrefix', label: 'เลขที่หนังสือ (ส่วนหน้า)', hint: 'ข้อความหลังคำว่า "ที่"' },
        ],
      },
      {
        id: 'staff', label: 'เจ้าหน้าที่ผู้รับผิดชอบ', key: 'STAFF', doc: 'staff', note: 'ลงท้ายอีเมลที่ส่งถึงบริษัท และเป็นช่องทางส่งแบบตอบรับคืน',
        fields: [
          { k: 'name', label: 'ชื่อ-นามสกุล' },
          { k: 'unit', label: 'งาน / หน่วยงาน', type: 'lines', hint: 'บรรทัดละ 1 บรรทัด ใช้ลงท้ายอีเมล' },
          { k: 'phone', label: 'เบอร์โทรศัพท์' },
          { k: 'email', label: 'อีเมล', hint: 'พิมพ์ในแบบตอบรับให้บริษัทส่งกลับ' },
        ],
      },
    ],
    programs: [
      {
        id: 'programs', label: 'หลักสูตร', key: 'PROGRAMS', doc: 'request', programs: true,
        note: 'ชื่อหลักสูตรคือรายการที่นักศึกษาเลือกในฟอร์ม ถ้าเปลี่ยนชื่อ คำขอเดิมที่ใช้ชื่อเก่าจะไม่พบข้อมูลชั่วโมงและผู้ประสานงาน',
      },
      { id: 'types', label: 'คำเรียกประเภท', key: 'TYPE_PHRASE', doc: 'types', dynamic: true, note: 'ใช้แทน {ประเภท} ในหนังสือและอีเมล' },
    ],
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const asLines = v => (Array.isArray(v) ? v : String(v ?? '').split('\n')).join('\n');
  const splitLines = s => String(s).split('\n').map(x => x.trim()).filter(Boolean);

  /* ป้ายกำกับล่องหน: แทรกหน้าค่าของแต่ละช่องก่อนสร้างตัวอย่าง เพื่อรู้ว่าช่องไหนไปโผล่ตรงไหนในเอกสาร
   * (ใช้อักขระในช่วง Private Use แล้วลบออกก่อนแสดงผล ไม่ต้องแก้แม่แบบเอกสาร) */
  const TAG = '\uE000';
  const TAGS = /\uE000([\uE100-\uF8FF])/g;
  const untag = s => String(s).replace(TAGS, '');
  const tagLines = (value, i) => value.split('\n')
    .map(line => (line.trim() ? TAG + String.fromCharCode(0xE100 + i) + line.trim() : line)).join('\n');

  window.SettingsPage = function (root, opts) {
    const C = window.APP_CONFIG;
    let pageId = 'intern';
    const tabOf = {};          // หน้า → แท็บที่เปิดล่าสุด
    let dirty = false;
    let saving = false;
    let lastField = null;
    let active = -1;           // ลำดับช่องที่กำลังแก้ (ใช้ไฮไลต์ในตัวอย่าง)

    const fields = () => [...root.querySelectorAll('.tpl-form fieldset input, .tpl-form fieldset textarea')];

    const tab = () => PAGES[pageId].find(t => t.id === tabOf[pageId]) || PAGES[pageId][0];

    /* ---------- ฟอร์ม ---------- */
    function input(t, f, value) {
      const id = `set-${t.key}-${f.k}`;
      const v = f.type === 'lines' ? asLines(value) : String(value ?? '');
      const rows = 2;   // ความสูงจริงปรับตามเนื้อหาใน grow()
      const ctl = f.type === 'lines' || f.type === 'area'
        ? `<textarea id="${id}" data-k="${esc(f.k)}" data-type="${f.type}" rows="${rows}">${esc(v)}</textarea>`
        : `<input id="${id}" data-k="${esc(f.k)}" value="${esc(v)}"${f.keepSpace ? ' data-type="raw"' : ''}>`;
      return `<div class="set-field"><label for="${id}">${esc(f.label)}</label>${ctl}${f.hint ? `<p class="hint">${esc(f.hint)}</p>` : ''}</div>`;
    }

    function programRow(name, p = {}) {
      const co = p.coordinator || {};
      return `<div class="prog">
        <div class="set-grid">
          <div class="set-field"><label>ชื่อหลักสูตร</label><input data-p="name" value="${esc(name)}"></div>
          <div class="set-field"><label>จำนวนชั่วโมง</label><input data-p="hours" inputmode="numeric" value="${esc(p.hours ?? '')}"></div>
        </div>
        <div class="set-field"><label>ฝึกงานด้าน (แทน {ด้าน})</label><textarea data-p="focus" rows="2">${esc(p.focus)}</textarea></div>
        <div class="set-grid">
          <div class="set-field"><label>ผู้ประสานงาน</label><input data-p="coName" value="${esc(co.name)}"></div>
          <div class="set-field"><label>โทร</label><input data-p="coPhone" value="${esc(co.phone)}"></div>
        </div>
        <button type="button" class="btn sm ghost prog-del" data-act="del-prog">ลบหลักสูตรนี้</button>
      </div>`;
    }

    function body(t, val) {
      if (t.programs) {
        return `<div class="progs">${Object.keys(val || {}).map(n => programRow(n, val[n])).join('')}</div>
          <button type="button" class="btn sm" data-act="add-prog">${window.Icon('plus')} เพิ่มหลักสูตร</button>`;
      }
      if (t.dynamic) return Object.keys(val || {}).map(k => input(t, { k, label: k }, val[k])).join('');
      return t.fields.map(f => input(t, f, (val || {})[f.k])).join('');
    }

    function varsHelp(t) {
      if (!t.vars) return '';
      const V = window.AppSettings.VARS[t.vars];
      return `<details class="vars"><summary>ช่องแทนค่าที่ใช้ได้ (กดเพื่อแทรกตรงตำแหน่งที่พิมพ์)</summary>
        <p class="muted">${esc(VAR_HELP)}</p>
        <div class="var-list">${Object.keys(V).map(k =>
          `<button type="button" class="var" data-var="${esc(k)}" title="${esc(V[k])}">{${esc(k)}}</button>`).join('')}</div></details>`;
    }

    function render(values) {
      const tabs = PAGES[pageId];
      const t = tab();
      tabOf[pageId] = t.id;
      root.innerHTML = `
        ${tabs.length > 1 ? `<nav class="tabs tpl-tabs">${tabs.map(x =>
          `<button type="button" class="tab ${x === t ? 'active' : ''}" data-doc="${x.id}">${esc(x.label)}</button>`).join('')}</nav>` : ''}
        <div class="tpl">
          <section class="tpl-form">
            <div class="tpl-bar">
              <strong>${esc(t.label)}</strong>
              <span class="tpl-state"></span>
              <div class="spacer"></div>
              <button type="button" class="btn sm ghost" data-act="defaults">ใช้ค่าเริ่มต้น</button>
              <button type="button" class="btn sm ghost" data-act="cancel">ยกเลิก</button>
              <button type="button" class="btn sm primary" data-act="save">บันทึก</button>
            </div>
            ${t.note ? `<p class="muted tpl-note">${esc(t.note)}</p>` : ''}
            ${varsHelp(t)}
            <fieldset>${body(t, values === undefined ? C[t.key] : values)}</fieldset>
          </section>
          <aside class="tpl-desk">
            <div class="tpl-desk-head">
              <span class="tpl-where" aria-live="polite"></span>
              <span class="muted">ข้อมูลสมมติ · กดข้อความเพื่อไปยังช่องแก้ไข</span>
            </div>
            <div class="tpl-sheets"></div>
          </aside>
        </div>`;
      lastField = null;
      active = -1;
      paintState();
      fields().forEach(grow);
      sizeDesk();
      preview();
      watch.disconnect();
      watch.observe(root.querySelector('.tpl-sheets'));
    }

    // กรอบตัวอย่างสูงเท่าที่เห็นบนจอจริง ไม่ล้นใต้ขอบจอ (จอแคบวางต่อใต้ฟอร์ม ไม่ต้องจำกัด)
    function sizeDesk() {
      const desk = root.querySelector('.tpl-desk');
      if (!desk || !root.offsetParent) return;
      desk.style.maxHeight = window.matchMedia('(max-width: 1150px)').matches ? ''
        : `${window.innerHeight - Math.max(desk.getBoundingClientRect().top, 12) - 12}px`;
    }
    window.addEventListener('scroll', sizeDesk, { passive: true });
    window.addEventListener('resize', sizeDesk);

    // กล่องข้อความสูงพอดีกับเนื้อหา ไม่ต้องเลื่อนในกล่อง
    function grow(el) {
      if (el.tagName !== 'TEXTAREA') return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight + 2}px`;
    }

    function paintState() {
      const state = root.querySelector('.tpl-state');
      if (!state) return;
      state.textContent = saving ? 'กำลังบันทึก…' : dirty ? 'ยังไม่ได้บันทึก' : '';
      root.querySelector('[data-act="save"]').disabled = saving || !dirty;
      root.querySelector('[data-act="cancel"]').disabled = saving || !dirty;
      root.querySelector('[data-act="defaults"]').disabled = saving;
      root.querySelector('.tpl-form fieldset').disabled = saving;
    }

    function collect(t, strict, read = el => el.value) {
      if (t.programs) {
        const out = {};
        root.querySelectorAll('.prog').forEach(pr => {
          const g = k => read(pr.querySelector(`[data-p="${k}"]`)).trim();
          const name = g('name');
          if (!name && !g('hours') && !g('focus')) return;
          if (!name) { if (strict) throw new Error('กรอกชื่อหลักสูตรให้ครบ'); return; }
          if (out[name] && strict) throw new Error(`ชื่อหลักสูตรซ้ำ: ${name}`);
          const hours = g('hours');
          const numeric = /^[0-9]+$/.test(untag(hours));
          if (hours && !numeric && strict) throw new Error(`จำนวนชั่วโมงของ "${name}" ต้องเป็นตัวเลข`);
          out[name] = { hours: numeric ? (strict ? Number(hours) : hours) : '', focus: g('focus'), coordinator: { name: g('coName'), phone: g('coPhone') } };
        });
        if (strict && !Object.keys(out).length) throw new Error('ต้องมีอย่างน้อย 1 หลักสูตร');
        return out;
      }
      const out = {};
      root.querySelectorAll('[data-k]').forEach(i => {
        out[i.dataset.k] = i.dataset.type === 'lines' ? splitLines(read(i))
          : i.dataset.type === 'raw' ? read(i) : read(i).trim();
      });
      return out;
    }

    /* ---------- ตัวอย่าง ---------- */
    // ค่าตั้งค่าที่ใช้อยู่ + ค่าที่กำลังพิมพ์ในหน้านี้ (ยังไม่บันทึก) โดยติดป้ายกำกับของแต่ละช่องไว้
    function draftConfig(t) {
      const all = fields();
      const val = collect(t, false, el => tagLines(el.value, all.indexOf(el)));
      return { ...C, [t.key]: t.programs ? val : { ...C[t.key], ...val } };
    }

    function sample(t, cfg) {
      const styles = (cfg.LETTER || {}).styleByType || {};
      const style = t.style || 'intern';
      const el = fields()[active];
      // กำลังแก้คำเรียกประเภท/หลักสูตรไหน ให้ตัวอย่างใช้อันนั้น
      const typeKey = (t.dynamic && el && el.dataset.k) || Object.keys(styles).find(k => styles[k] === style) || 'ฝึกงาน';
      const names = Object.keys(cfg.PROGRAMS);
      const card = t.programs && el && el.closest('.prog');
      const editing = card && card.querySelector('[data-p="name"]').value.trim();
      const program = (editing && names.find(n => untag(n) === editing)) || names[0] || '';
      return {
        docNo: '', issuedDate: '', sendNo: '', sendDate: '',
        typeKey, typePhrase: esc(cfg.TYPE_PHRASE[typeKey] || typeKey),
        position: 'Creative/Content Creator', programKey: program, program: esc(program),
        companyName: 'บริษัท ตัวอย่างมีเดีย จำกัด', recipientName: '', recipient: 'ฝ่ายทรัพยากรบุคคล',
        companyAddress: '99 ถนนตัวอย่าง แขวงลาดกระบัง เขตลาดกระบัง กรุงเทพมหานคร 10520',
        startDate: '23 พฤศจิกายน 2569', endDate: '12 มีนาคม 2570',
        students: [
          { title: 'นาย', name: 'สมมติ ตัวอย่างหนึ่ง', studentId: '00000001', phone: '0800000001' },
          { title: 'นางสาว', name: 'สมมติ ตัวอย่างสอง', studentId: '00000002', phone: '0800000002' },
        ],
      };
    }

    function mailPreview(cfg) {
      const M = cfg.MAIL, S = cfg.STAFF, d = sample(tab(), cfg);
      const vars = {
        'ประเภท': cfg.TYPE_PHRASE[d.typeKey] || d.typeKey,
        'บริษัท': d.companyName,
        'ผู้รับ': d.recipient,
        'รายชื่อนักศึกษา': d.students.map(s => s.title + s.name).join(', '),
        'คณะ': cfg.ORG.name,
        'สถาบัน': cfg.ORG.institution,
        'ชื่อเจ้าหน้าที่': S.name,
        'หน่วยงานเจ้าหน้าที่': splitLines(asLines(S.unit)).join('\n'),
        'โทรเจ้าหน้าที่': S.phone,
        'อีเมลเจ้าหน้าที่': S.email,
      };
      const fill = s => esc(window.fillText(s, vars));
      return `<div class="mail">
        <div class="mail-meta"><span>จาก</span><b>${esc(M.senderName)}</b>
          <span>เรื่อง</span><b>${fill(M.subject)}</b>
          ${M.cc ? `<span>สำเนา</span><b>${esc(M.cc)}</b>` : ''}
          <span>ไฟล์แนบ</span><b>${window.Icon('clip')} ${esc(M.filePrefix)}ตัวอย่างมีเดีย.pdf</b></div>
        <div class="mail-body">${fill(M.body).split('\n').map(l => `<div>${l || '<br>'}</div>`).join('')}</div>
      </div>`;
    }

    // เปลี่ยนป้ายกำกับในข้อความเป็น data-f บนกล่องที่ครอบข้อความนั้น แล้วลบป้ายออก
    function readTags(el) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.nodeValue.includes(TAG)) continue;
        const box = node.parentElement;
        const ids = new Set((box.dataset.f || '').split(' ').filter(Boolean));
        for (const m of node.nodeValue.matchAll(TAGS)) ids.add(String(m[1].charCodeAt(0) - 0xE100));
        box.dataset.f = [...ids].join(' ');
        node.nodeValue = untag(node.nodeValue);
      }
    }

    function preview() {
      const t = tab();
      const box = root.querySelector('.tpl-sheets');
      if (!box) return;
      const desk = box.closest('.tpl-desk');
      const scrolled = desk.scrollTop;
      const cfg = draftConfig(t);

      const pagesOf = (doc, style) => {
        const d = sample({ ...t, style }, cfg);
        const temp = document.createElement('div');
        temp.innerHTML = doc === 'sendoff' ? window.renderSendoff(d, cfg) : window.renderLetter(d, cfg);
        readTags(temp);
        let pages = [...temp.querySelectorAll('.page')];
        if (doc === 'request') pages = pages.filter(p => p.classList.contains('letter-page'));
        if (doc === 'reply') pages = pages.filter(p => p.classList.contains('reply-page'));
        return pages.map(p => `<div class="tpl-sheet"><div class="tpl-scale">${p.outerHTML}</div></div>`).join('');
      };
      const mail = () => {
        const temp = document.createElement('div');
        temp.innerHTML = mailPreview(cfg);
        readTags(temp);
        return temp.innerHTML;
      };

      box.innerHTML = t.doc === 'mail' ? mail()
        : t.doc === 'staff' ? mail() + pagesOf('reply', 'intern')
        : t.doc === 'types' ? mail() + pagesOf('request', 'intern')
          : pagesOf(t.doc, t.style) || '<p class="muted">ปิดการพิมพ์หน้านี้ไว้ (LETTER.replyForm ใน config.js)</p>';
      fit();
      desk.scrollTop = scrolled;
      highlight(false);
    }

    function highlight(scroll) {
      const box = root.querySelector('.tpl-sheets');
      const where = root.querySelector('.tpl-where');
      if (!box) return;
      box.querySelectorAll('.hl').forEach(el => el.classList.remove('hl'));
      const field = fields()[active];
      if (!field) { where.textContent = 'ตัวอย่าง'; where.className = 'tpl-where'; return; }
      const hits = box.querySelectorAll(`[data-f~="${active}"]`);
      hits.forEach(el => el.classList.add('hl'));
      const label = field.closest('.set-field').querySelector('label').textContent;
      where.textContent = hits.length
        ? `กำลังแก้: ${label}${hits.length > 1 ? ` (${hits.length} จุด)` : ''}`
        : `"${label}" ${field.value.trim() ? 'ไม่ปรากฏในตัวอย่างนี้' : 'ยังว่าง จึงไม่มีในตัวอย่าง'}`;
      where.className = `tpl-where ${hits.length ? 'on' : 'off'}`;
      if (!scroll || !hits.length) return;

      // เลื่อนเฉพาะกรอบตัวอย่าง ให้จุดแรกอยู่ในส่วนที่มองเห็นบนจอ
      const desk = box.closest('.tpl-desk');
      const frame = desk.getBoundingClientRect();
      const top = Math.max(frame.top, 0) + 48;
      const bottom = Math.min(frame.bottom, window.innerHeight) - 12;
      const hit = hits[0].getBoundingClientRect();
      if (bottom > top && (hit.top < top || hit.bottom > bottom)) {
        desk.scrollBy({ top: hit.top - top - Math.max(0, (bottom - top - hit.height) / 3), behavior: 'smooth' });
      }
    }

    function fit() {
      root.querySelectorAll('.tpl-sheet').forEach(sheet => {
        const page = sheet.querySelector('.page');
        if (!page || !sheet.clientWidth) return;
        const scale = Math.min(1, sheet.clientWidth / page.offsetWidth);
        sheet.firstElementChild.style.transform = `scale(${scale})`;
        sheet.style.height = `${page.offsetHeight * scale}px`;
      });
    }
    // ความกว้างของกรอบเปลี่ยนได้ (ย่อจอ แถบเลื่อนโผล่) จึงคอยปรับขนาดหน้ากระดาษตาม
    const watch = new ResizeObserver(() => requestAnimationFrame(fit));
    window.addEventListener('resize', () => fields().forEach(grow));
    if (document.fonts) document.fonts.addEventListener('loadingdone', fit);

    function changed() {
      dirty = true;
      paintState();
      fields().forEach(grow);
      preview();
    }

    /* ---------- บันทึก ---------- */
    async function save() {
      const t = tab();
      let val;
      try { val = collect(t, true); } catch (err) { opts.toast(err.message, true); return; }
      saving = true;
      paintState();
      try {
        // โหลดค่าล่าสุดก่อน เพื่อไม่ให้ทับหมวดอื่นด้วยค่าเก่าที่จำไว้ในเครื่อง
        if (!(await window.AppSettings.load())) {
          opts.toast('โหลดค่าล่าสุดจากระบบไม่ได้ ลองบันทึกอีกครั้ง', true);
          return;
        }
        const stored = window.AppSettings.stored();
        const next = { ...stored, [t.key]: t.programs ? val : { ...(stored[t.key] || {}), ...val } };
        const saved = await opts.save(next);
        window.AppSettings.apply(saved);
        dirty = false;
        saving = false;
        if (tab() === t) render();
        opts.toast(`บันทึก "${t.label}" แล้ว`);
        if (opts.onSaved) opts.onSaved(t.key);
      } catch (_) {   // แสดงข้อผิดพลาดใน opts.save แล้ว
      } finally {
        saving = false;
        paintState();
      }
    }

    const leave = () => {
      if (saving) { opts.toast('กำลังบันทึก รอสักครู่'); return false; }
      if (dirty && !confirm('ยังไม่ได้บันทึกการแก้ไข ออกจากหน้านี้โดยไม่บันทึก?')) return false;
      dirty = false;
      return true;
    };

    root.addEventListener('focusin', e => {
      if (!e.target.matches('input, textarea')) return;
      lastField = e.target;
      active = fields().indexOf(e.target);
      if (tab().programs || tab().dynamic) preview();
      highlight(true);
    });
    root.addEventListener('input', e => { if (e.target.matches('input, textarea')) changed(); });
    // Ctrl+S บันทึก (ใช้ code เพราะแป้นพิมพ์ภาษาไทยส่งตัวอักษรไทยมาแทน s)
    document.addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || e.code !== 'KeyS' || !root.offsetParent) return;
      e.preventDefault();
      if (dirty && !saving) save();
    });

    root.addEventListener('click', e => {
      // กดข้อความในตัวอย่าง → ไปที่ช่องที่ควบคุมข้อความนั้น
      const spot = e.target.closest('.tpl-sheets [data-f]');
      if (spot) {
        const field = fields()[Number(spot.dataset.f.split(' ')[0])];
        if (field) {
          field.scrollIntoView({ block: 'center' });
          field.focus({ preventScroll: true });
          highlight(false);
        }
        return;
      }
      const b = e.target.closest('[data-act], [data-var], [data-doc]');
      if (!b) return;
      const t = tab();

      if (b.dataset.doc) {
        if (b.dataset.doc !== t.id && leave()) { tabOf[pageId] = b.dataset.doc; render(); }
        return;
      }
      if (b.dataset.var) {
        const f = lastField && root.contains(lastField) ? lastField : root.querySelector('.tpl-form fieldset textarea, .tpl-form fieldset input');
        if (!f || saving) return;
        const text = `{${b.dataset.var}}`;
        const s = f.selectionStart ?? f.value.length, en = f.selectionEnd ?? s;
        f.value = f.value.slice(0, s) + text + f.value.slice(en);
        f.focus();
        f.setSelectionRange(s + text.length, s + text.length);
        changed();
        return;
      }

      const act = b.dataset.act;
      if (act === 'save') save();
      else if (act === 'cancel') { dirty = false; render(); }
      else if (act === 'defaults') {
        if (!confirm(`แทนค่าในหน้า "${t.label}" ด้วยค่าเริ่มต้นจาก config.js?\n(ยังไม่บันทึกจนกว่าจะกดบันทึก)`)) return;
        dirty = true;
        render(window.AppSettings.defaults()[t.key]);
      } else if (act === 'add-prog') {
        root.querySelector('.progs').insertAdjacentHTML('beforeend', programRow('', {}));
        root.querySelector('.progs .prog:last-child input').focus();
        changed();
      } else if (act === 'del-prog') {
        b.closest('.prog').remove();
        changed();
      }
    });

    return {
      show(id) { pageId = id; dirty = false; render(); },
      leave,
      refresh() { if (!dirty && !saving && root.innerHTML) render(); },
      isDirty: () => dirty,
      discard() { dirty = false; root.innerHTML = ''; },
    };
  };
})();
