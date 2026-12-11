/* ฟอร์มคำขอหนังสือส่งตัว ใช้ร่วมกันระหว่างหน้านักศึกษา (form.html) และหน้าเจ้าหน้าที่ (index.html)
 *
 *   const rf = RequestForm(element, {
 *     id: 'student',            // ใช้นำหน้า id ของช่องกรอก (ห้ามซ้ำกันในหน้าเดียว)
 *     preview: true,            // แสดงตัวอย่างหนังสือคู่กับฟอร์ม
 *     confirm: false,           // ต้องติ๊กยืนยันก่อนส่ง
 *     submitLabel: 'ส่งคำขอ',
 *     onSubmit: async (data, values) => {},   // data = { หัวคอลัมน์ในชีท: ค่า }
 *     onChange: values => {},
 *   });
 *   rf.setValues({...}); rf.values(); rf.refresh();
 */
(() => {
  const ADDRESS = ['addrNo', 'addrRoad', 'addrSoi', 'subdistrict', 'district', 'province', 'postcode'];
  const AUTO = ['subdistrict', 'district', 'province', 'postcode'];   // ช่องที่ช่วยกรอกจากฐานข้อมูล
  const FIELD_NAMES = ['title', 'firstName', 'lastName', 'studentId', 'program', 'studentEmail', 'phone', 'type',
    'startDate', 'endDate', 'companyName', 'position', 'recipientName', 'recipient', ...ADDRESS, 'companyEmail'];
  const OPTIONAL = ['position', 'recipientName', 'addrRoad', 'addrSoi'];
  const BLANKS = {
    title: 'คำนำหน้า', name: 'ชื่อ-นามสกุล', studentId: 'รหัสนักศึกษา', program: 'สาขาวิชา',
    type: 'ประเภท', companyName: 'ชื่อบริษัท', recipient: 'ตำแหน่งผู้รับ',
    startDate: 'วันที่เริ่ม', endDate: 'วันที่สิ้นสุด',
  };
  const TYPE_DESC = {
    'ฝึกงาน': 'ฝึกประสบการณ์ระยะสั้นตามหลักสูตร',
    'สหกิจศึกษา': 'ปฏิบัติงานเต็มเวลาอย่างน้อย 16 สัปดาห์',
  };
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const parseDate = v => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  };
  const thaiDate = v => {
    const d = parseDate(v);
    return d ? d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  };
  // ค่าวันที่จากชีท (ISO) → รูปแบบของ <input type=date>
  const toInputDate = v => {
    if (!v) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    const d = new Date(v);
    return isNaN(d) ? '' : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  function chip(name, value) {
    return `<label class="chip"><input type="radio" name="${name}" value="${esc(value)}"><span>${esc(value)}</span></label>`;
  }

  function markup(C, p, opts) {
    const S = C.STUDENT_FORM;
    const textField = (k, label, opt, hint) => `
              <div class="field">
                <label for="${p}-${k}">${label}${opt ? ` <span class="opt-tag">${opt}</span>` : ''}</label>
                <input id="${p}-${k}" name="${k}" autocomplete="off">
                ${hint ? `<p class="hint">${hint}</p>` : ''}
                <p class="error" data-for="${k}"></p>
              </div>`;
    const acField = (k, label, mode) => `
              <div class="field">
                <label for="${p}-${k}">${label}</label>
                <div class="ac">
                  <input id="${p}-${k}" name="${k}" autocomplete="off" role="combobox" aria-autocomplete="list"
                    aria-expanded="false" aria-controls="${p}-${k}-list"${mode ? ` inputmode="${mode}" maxlength="5"` : ''}>
                  <ul id="${p}-${k}-list" class="ac-list" role="listbox" hidden></ul>
                </div>
                <p class="error" data-for="${k}"></p>
              </div>`;
    const programs = Object.keys(C.PROGRAMS);
    const types = Object.keys(C.TYPE_PHRASE);
    const submit = `
      <div class="rf-submit">
        ${opts.confirm ? `<label class="rf-confirm"><input type="checkbox" data-confirm> ข้าพเจ้าตรวจสอบข้อมูลแล้ว ถูกต้องครบถ้วน</label>` : ''}
        <button type="submit" class="rf-send">${esc(opts.submitLabel || 'บันทึก')}</button>
        <p class="rf-form-error" role="alert"></p>
      </div>`;

    return `
    <form class="rf-layout" novalidate>
      <div class="rf-fields">
        <fieldset>
          <legend>ข้อมูลนักศึกษา</legend>
          <div class="field">
            <span class="label" id="${p}-lb-title">คำนำหน้า</span>
            <div class="chips" role="radiogroup" aria-labelledby="${p}-lb-title" data-group="title">${S.prefixes.map(x => chip('title', x)).join('')}</div>
            <p class="error" data-for="title"></p>
          </div>
          <div class="row">
            <div class="field">
              <label for="${p}-firstName">ชื่อ</label>
              <input id="${p}-firstName" name="firstName" autocomplete="given-name">
              <p class="hint">ไม่ต้องใส่คำนำหน้า</p>
              <p class="error" data-for="firstName"></p>
            </div>
            <div class="field">
              <label for="${p}-lastName">นามสกุล</label>
              <input id="${p}-lastName" name="lastName" autocomplete="family-name">
              <p class="error" data-for="lastName"></p>
            </div>
          </div>
          <div class="row">
            <div class="field">
              <label for="${p}-studentId">รหัสนักศึกษา</label>
              <input id="${p}-studentId" name="studentId" inputmode="numeric">
              <p class="hint id-hint" hidden>ดึงจากอีเมลที่เข้าสู่ระบบ แก้ไขไม่ได้</p>
              <p class="error" data-for="studentId"></p>
            </div>
            <div class="field">
              <label for="${p}-program">หลักสูตร</label>
              <select id="${p}-program" name="program"><option value="">เลือกหลักสูตร</option>${programs.map(x => `<option>${esc(x)}</option>`).join('')}</select>
              <p class="error" data-for="program"></p>
            </div>
          </div>
          <div class="row">
            <div class="field">
              <label for="${p}-studentEmail">อีเมลนักศึกษา</label>
              <input id="${p}-studentEmail" name="studentEmail" type="email" autocomplete="email">
              <p class="hint">หนังสือฉบับลงนามจะส่งสำเนาถึงอีเมลนี้</p>
              <p class="error" data-for="studentEmail"></p>
            </div>
            <div class="field">
              <label for="${p}-phone">เบอร์โทรศัพท์</label>
              <input id="${p}-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel">
              <p class="error" data-for="phone"></p>
            </div>
          </div>
        </fieldset>

        <fieldset>
          <legend>ประเภทและช่วงเวลา</legend>
          <div class="field">
            <span class="label" id="${p}-lb-type">ประเภท</span>
            <div class="types" role="radiogroup" aria-labelledby="${p}-lb-type">
              ${types.map(t => `<label class="type"><input type="radio" name="type" value="${esc(t)}">
                <strong>${esc(t)}</strong>${TYPE_DESC[t] ? `<span>${esc(TYPE_DESC[t])}</span>` : ''}</label>`).join('')}
            </div>
            <p class="error" data-for="type"></p>
          </div>
          <div class="row">
            <div class="field">
              <label for="${p}-startDate">วันที่เริ่ม</label>
              <input id="${p}-startDate" name="startDate" type="date">
              <p class="error" data-for="startDate"></p>
            </div>
            <div class="field">
              <label for="${p}-endDate">วันที่สิ้นสุด</label>
              <input id="${p}-endDate" name="endDate" type="date">
              <p class="error" data-for="endDate"></p>
            </div>
          </div>
          <p class="duration" aria-live="polite"></p>
        </fieldset>

        <fieldset>
          <legend>สถานที่ฝึก</legend>
          <div class="field">
            <label for="${p}-companyName">ชื่อบริษัท / หน่วยงาน</label>
            <input id="${p}-companyName" name="companyName" autocomplete="organization">
            <p class="hint">ใช้ชื่อเต็มตามที่จดทะเบียน</p>
            <p class="error" data-for="companyName"></p>
          </div>
          ${textField('position', 'ตำแหน่งที่ฝึก', 'ถ้าทราบ', 'เช่น Creative/Content Creator พิมพ์ในแบบตอบรับสหกิจศึกษา')}
          <div class="row">
            <div class="field">
              <label for="${p}-recipientName">ชื่อผู้รับหนังสือ <span class="opt-tag">ถ้าทราบ</span></label>
              <input id="${p}-recipientName" name="recipientName">
              <p class="error" data-for="recipientName"></p>
            </div>
            <div class="field">
              <label for="${p}-recipient">ตำแหน่งผู้รับหนังสือ</label>
              <input id="${p}-recipient" name="recipient" list="${p}-recipient-list">
              <datalist id="${p}-recipient-list">
                <option value="ผู้จัดการ"><option value="ผู้จัดการฝ่ายทรัพยากรบุคคล"><option value="กรรมการผู้จัดการ"><option value="ผู้อำนวยการ">
              </datalist>
              <p class="hint">ถ้าไม่ทราบ ให้ใส่ "ผู้จัดการ"</p>
              <p class="error" data-for="recipient"></p>
            </div>
          </div>
          <div class="addr">
            <span class="label">ที่อยู่บริษัท</span>
            <p class="addr-legacy" hidden></p>
            <div class="row row3">
              ${textField('addrNo', 'เลขที่', '', 'รวมหมู่ที่ อาคาร ชั้น ถ้ามี')}
              ${textField('addrRoad', 'ถนน', 'ถ้ามี')}
              ${textField('addrSoi', 'ซอย', 'ถ้ามี')}
            </div>
            <p class="hint addr-tip">พิมพ์แขวง/ตำบล เขต/อำเภอ จังหวัด หรือรหัสไปรษณีย์ แล้วเลือกจากรายการ ระบบจะกรอกช่องที่เหลือให้</p>
            <div class="row">
              ${acField('subdistrict', 'แขวง / ตำบล')}
              ${acField('district', 'เขต / อำเภอ')}
            </div>
            <div class="row">
              ${acField('province', 'จังหวัด')}
              ${acField('postcode', 'รหัสไปรษณีย์', 'numeric')}
            </div>
            <p class="addr-full" aria-live="polite"></p>
          </div>
          <div class="field">
            <label for="${p}-companyEmail">อีเมลบริษัท</label>
            <input id="${p}-companyEmail" name="companyEmail" type="email">
            <p class="hint">อีเมลฝ่ายบุคคลหรือพี่เลี้ยง ระบบจะส่งหนังสือฉบับลงนามไปที่อีเมลนี้</p>
            <p class="error" data-for="companyEmail"></p>
          </div>
        </fieldset>

        <div class="hp" aria-hidden="true"><label>เว็บไซต์ <input name="website" tabindex="-1" autocomplete="off"></label></div>
        ${opts.preview ? '' : submit}
      </div>
      ${opts.preview ? `
      <aside class="rf-desk">
        <div class="rf-desk-head"><span>ตัวอย่างหนังสือ</span><span class="rf-blank-count"></span></div>
        <div class="rf-sheet"><div class="rf-letter"></div></div>
        ${submit}
      </aside>` : ''}
    </form>`;
  }

  window.RequestForm = function (root, opts = {}) {
    const C = window.APP_CONFIG;
    const F = C.FIELDS;
    const p = opts.id || 'rf';
    root.classList.add('rf');
    root.classList.toggle('rf-has-preview', !!opts.preview);
    root.innerHTML = markup(C, p, opts);

    const form = root.querySelector('form');
    const q = s => root.querySelector(s);
    const touched = new Set();
    const sendBtn = q('.rf-send');
    const sendLabel = sendBtn.textContent;

    function values() {
      const fd = new FormData(form);
      const v = {};
      FIELD_NAMES.forEach(k => { v[k] = String(fd.get(k) ?? '').trim(); });
      v.name = [v.firstName, v.lastName].filter(Boolean).join(' ');
      v.companyAddress = window.ThaiAddress ? window.ThaiAddress.compose(v) : ADDRESS.map(k => v[k]).filter(Boolean).join(' ');
      return v;
    }

    function validate(v) {
      const e = {};
      FIELD_NAMES.forEach(k => { if (!v[k] && !OPTIONAL.includes(k)) e[k] = 'กรุณากรอกข้อมูลนี้'; });
      ['title', 'program', 'type'].forEach(k => { if (!v[k]) e[k] = 'กรุณาเลือก'; });
      if (v.studentId && !/^[0-9-]+$/.test(v.studentId)) e.studentId = 'กรอกเฉพาะตัวเลข';
      if (v.phone && !/^0[0-9]{8,9}$/.test(v.phone.replace(/[-\s]/g, ''))) e.phone = 'กรอกเบอร์โทร 9–10 หลัก ขึ้นต้นด้วย 0';
      if (v.studentEmail && !EMAIL.test(v.studentEmail)) e.studentEmail = 'รูปแบบอีเมลไม่ถูกต้อง';
      if (v.companyEmail && !EMAIL.test(v.companyEmail)) e.companyEmail = 'รูปแบบอีเมลไม่ถูกต้อง';
      if (v.postcode && !/^[0-9]{5}$/.test(v.postcode)) e.postcode = 'รหัสไปรษณีย์ 5 หลัก';
      if (!e.subdistrict && !e.district && !e.province && !e.postcode && window.ThaiAddress) {
        const msg = window.ThaiAddress.check(v);
        if (msg) e.subdistrict = msg + ' เลือกจากรายการที่ระบบแนะนำ';
      }
      const s = parseDate(v.startDate), en = parseDate(v.endDate);
      if (s && en && en < s) e.endDate = 'วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม';
      return e;
    }

    function showErrors(errs, all) {
      FIELD_NAMES.forEach(k => {
        const msg = (all || touched.has(k)) ? (errs[k] || '') : '';
        const el = q(`.error[data-for="${k}"]`);
        if (el) el.textContent = msg;
        form.querySelectorAll(`[name="${k}"]`).forEach(i => i.setAttribute('aria-invalid', msg ? 'true' : 'false'));
      });
    }

    function renderPreview(v) {
      if (!opts.preview) return;
      let blanks = 0;
      const show = (k, text) => {
        if (text) return esc(text);
        blanks++;
        return `<mark class="blank">${BLANKS[k]}</mark>`;
      };
      const d = {
        letterOnly: true,
        docNo: opts.docNo || '', issuedDate: opts.issuedDate || '',
        students: [{
          title: show('title', v.title),
          name: show('name', v.name),
          studentId: show('studentId', v.studentId),
          phone: esc(v.phone.replace(/[-\s]/g, '')),
        }],
        typeKey: v.type,
        position: esc(v.position),
        programKey: v.program,
        program: show('program', v.program),
        typePhrase: show('type', v.type && (C.TYPE_PHRASE[v.type] || v.type)),
        companyName: show('companyName', v.companyName),
        recipientName: esc(v.recipientName),
        recipient: show('recipient', v.recipient),
        companyAddress: esc(v.companyAddress),
        startDate: show('startDate', thaiDate(v.startDate)),
        endDate: show('endDate', thaiDate(v.endDate)),
      };
      q('.rf-letter').innerHTML = window.renderLetter(d, C);
      const bc = q('.rf-blank-count');
      bc.textContent = blanks ? `เหลือ ${blanks} จุดที่ยังว่าง` : 'ข้อมูลในหนังสือครบแล้ว';
      bc.classList.toggle('ok', !blanks);
      fit();
    }

    function fit() {
      if (!opts.preview) return;
      const page = q('.rf-letter .page');
      const sheet = q('.rf-sheet');
      if (!page || !sheet.clientWidth) return;
      const scale = sheet.clientWidth / page.offsetWidth;
      q('.rf-letter').style.transform = `scale(${scale})`;
      sheet.style.height = `${page.offsetHeight * scale}px`;
    }

    function renderDuration(v) {
      const s = parseDate(v.startDate), e = parseDate(v.endDate);
      const out = q('.duration');
      if (!s || !e || e < s) { out.textContent = ''; return; }
      const days = Math.round((e - s) / 86400000) + 1;
      const weeks = Math.floor(days / 7), rest = days % 7;
      out.textContent = `รวม ${days} วัน` + (weeks ? ` (${weeks} สัปดาห์${rest ? ` ${rest} วัน` : ''})` : '');
    }

    function update() {
      const v = values();
      const full = q('.addr-full');
      full.textContent = ADDRESS.some(k => v[k]) ? `ที่อยู่ที่จะบันทึก: ${v.companyAddress}` : '';
      renderPreview(v);
      renderDuration(v);
      showErrors(validate(v), false);
      if (opts.onChange) opts.onChange(v);
    }

    // เพิ่มตัวเลือกที่ไม่มีในรายการ (เช่น ข้อมูลเก่าจากชีท) เพื่อไม่ให้ค่าหาย
    function ensureOption(k, val) {
      if (!val) return;
      if (k === 'program') {
        const sel = form.elements.program;
        if (![...sel.options].some(o => o.value === val)) sel.add(new Option(val, val));
      }
      if (k === 'title' && ![...form.querySelectorAll('[name="title"]')].some(i => i.value === val)) {
        q('[data-group="title"]').insertAdjacentHTML('beforeend', chip('title', val));
      }
    }

    // นักศึกษาที่เข้าสู่ระบบแล้ว: รหัสและอีเมลมาจากบัญชี Google แก้ไม่ได้
    let identity = null;
    function setIdentity(id) {
      identity = id;
      ['studentId', 'studentEmail'].forEach(k => {
        form.elements[k].readOnly = !!id;
        form.elements[k].classList.toggle('locked', !!id);
      });
      q('.id-hint').hidden = !id;
      if (id) { form.elements.studentId.value = id.studentId; form.elements.studentEmail.value = id.email; update(); }
    }

    function setValues(v = {}, extra = {}) {
      form.reset();
      touched.clear();
      opts.docNo = extra.docNo || '';
      opts.issuedDate = extra.issuedDate || '';
      v = { ...v };
      if (!v.firstName && !v.lastName && v.name) {    // ข้อมูลเก่าที่เก็บเป็น "ชื่อ-นามสกุล" ช่องเดียว
        const parts = String(v.name).trim().split(/\s+/);
        v.firstName = parts.shift() || '';
        v.lastName = parts.join(' ');
      }
      if (identity) { v.studentId = identity.studentId; v.studentEmail = identity.email; }
      FIELD_NAMES.forEach(k => {
        const val = /Date$/.test(k) ? toInputDate(v[k]) : String(v[k] ?? '').trim();
        ensureOption(k, val);
        form.querySelectorAll(`[name="${k}"]`).forEach(el => {
          if (el.type === 'radio') el.checked = el.value === val;
          else el.value = val;
        });
      });
      // คำขอเก่าที่เก็บที่อยู่เป็นข้อความเดียว: แสดงไว้ให้คัดลอกลงช่องที่แยกแล้ว
      const legacy = q('.addr-legacy');
      const old = String(v.companyAddress ?? '').trim();
      legacy.hidden = !old || ADDRESS.some(k => String(v[k] ?? '').trim());
      legacy.textContent = legacy.hidden ? '' : `ที่อยู่เดิม: ${old}`;
      q('.rf-form-error').textContent = '';
      closeList();
      update();
    }

    /* ---------- ช่วยกรอกที่อยู่ ---------- */
    let ac = { input: null, items: [], active: -1 };

    function closeList() {
      root.querySelectorAll('.ac-list').forEach(ul => { ul.hidden = true; ul.innerHTML = ''; });
      root.querySelectorAll('.ac input').forEach(i => { i.setAttribute('aria-expanded', 'false'); i.removeAttribute('aria-activedescendant'); });
      ac = { input: null, items: [], active: -1 };
    }

    function openList(input) {
      const TA = window.ThaiAddress;
      if (!TA || !TA.ready()) return;
      const v = values();
      const items = TA.suggest(input.name, input.value, v);
      closeList();
      if (!items.length) return;
      const ul = input.parentElement.querySelector('.ac-list');
      ul.innerHTML = items.map((it, i) =>
        `<li id="${ul.id}-${i}" role="option" data-i="${i}">${esc(TA.label(it))}</li>`).join('');
      ul.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      ac = { input, items, active: -1 };
    }

    function highlight(i) {
      const ul = ac.input.parentElement.querySelector('.ac-list');
      ac.active = (i + ac.items.length) % ac.items.length;
      ul.querySelectorAll('li').forEach((li, j) => li.setAttribute('aria-selected', j === ac.active ? 'true' : 'false'));
      const li = ul.children[ac.active];
      ac.input.setAttribute('aria-activedescendant', li.id);
      li.scrollIntoView({ block: 'nearest' });
    }

    function choose(i) {
      const pick = ac.items[i];
      if (!pick) return;
      const TA = window.ThaiAddress;
      const m = { ...values(), ...pick };
      const fill = { ...pick };
      // เลือกจังหวัด/อำเภอใหม่ ถ้าช่องระดับล่างที่กรอกไว้ไม่อยู่ในนั้น → ล้างออก
      if (!('district' in pick) && m.district &&
        !TA.suggest('district', m.district, m, 50).some(x => x.district === m.district && x.province === m.province)) {
        fill.district = m.district = '';
      }
      if (!('subdistrict' in pick) && m.subdistrict &&
        !TA.suggest('subdistrict', m.subdistrict, { ...m, postcode: '' }, 50)
          .some(x => x.subdistrict === m.subdistrict && x.district === m.district && x.province === m.province)) {
        fill.subdistrict = ''; fill.postcode = '';
      }
      Object.keys(fill).forEach(k => { form.elements[k].value = fill[k]; touched.add(k); });
      closeList();
      update();
      const next = AUTO.map(k => form.elements[k]).find(el => !el.value);
      (next || form.elements.companyEmail).focus();
    }

    root.querySelectorAll('.ac input').forEach(input => {
      input.addEventListener('input', () => openList(input));
      input.addEventListener('focus', () => { if (input.value) openList(input); });
      input.addEventListener('blur', () => setTimeout(() => { if (ac.input === input) closeList(); }, 150));
      input.addEventListener('keydown', e => {
        if (ac.input !== input) { if (e.key === 'ArrowDown') { openList(input); if (ac.items.length) highlight(0); e.preventDefault(); } return; }
        if (e.key === 'ArrowDown') { highlight(ac.active + 1); e.preventDefault(); }
        else if (e.key === 'ArrowUp') { highlight(ac.active - 1); e.preventDefault(); }
        else if (e.key === 'Enter') { e.preventDefault(); choose(ac.active >= 0 ? ac.active : 0); }
        else if (e.key === 'Escape') { closeList(); e.preventDefault(); }
        else if (e.key === 'Tab' && !e.shiftKey && ac.items.length === 1) { e.preventDefault(); choose(0); }
      });
    });
    root.addEventListener('mousedown', e => {
      const li = e.target.closest('.ac-list li');
      if (!li) return;
      e.preventDefault(); // ไม่ให้ช่องกรอกเสียโฟกัสก่อนเลือก
      choose(Number(li.dataset.i));
    });

    form.addEventListener('input', update);
    form.addEventListener('change', e => { if (e.target.name) touched.add(e.target.name); update(); });
    form.addEventListener('focusout', e => {
      if (e.target.name) { touched.add(e.target.name); showErrors(validate(values()), false); }
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const errBox = q('.rf-form-error');
      errBox.textContent = '';
      const v = values();
      const errs = validate(v);
      showErrors(errs, true);
      const first = FIELD_NAMES.find(k => errs[k]);
      if (first) {
        form.querySelector(`[name="${first}"]`).focus();
        errBox.textContent = `ยังกรอกไม่ครบหรือไม่ถูกต้อง ${Object.keys(errs).length} ช่อง`;
        return;
      }
      const confirmBox = q('[data-confirm]');
      if (confirmBox && !confirmBox.checked) {
        errBox.textContent = 'ติ๊กยืนยันว่าตรวจข้อมูลแล้ว';
        confirmBox.focus();
        return;
      }

      // ใช้ชื่อตามฐานข้อมูล (เช่น พิมพ์ "กทม" → "กรุงเทพมหานคร")
      if (window.ThaiAddress) Object.assign(v, window.ThaiAddress.canonical(v));
      const data = {};
      [...FIELD_NAMES, 'name', 'companyAddress'].forEach(k => {
        if (F[k]) data[F[k]] = k === 'phone' ? v[k].replace(/[-\s]/g, '') : v[k];
      });

      sendBtn.disabled = true;
      sendBtn.textContent = 'กำลังบันทึก…';
      try {
        await opts.onSubmit(data, v, form.elements.website.value);
      } catch (err) {
        errBox.textContent = err.message === 'Failed to fetch'
          ? 'เชื่อมต่อระบบไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง ข้อมูลที่กรอกยังอยู่ครบ'
          : `บันทึกไม่สำเร็จ: ${err.message}`;
      } finally {
        sendBtn.disabled = false;
        sendBtn.textContent = sendLabel;
      }
    });

    window.addEventListener('resize', fit);
    if (document.fonts) document.fonts.ready.then(fit);
    update();

    return { setValues, setIdentity, values, refresh: fit, reset: () => setValues({}), form };
  };
})();
