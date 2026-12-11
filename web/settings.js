/* ค่าตั้งค่าที่แก้ได้จากหน้าเว็บ (ผู้บริหาร เจ้าหน้าที่ ข้อความในหนังสือ ฯลฯ)
 * เก็บไว้ที่ชีท "ตั้งค่าระบบ" ผ่าน Apps Script แล้วนำมาใช้แทนค่าเริ่มต้นใน config.js
 *
 *   await AppSettings.load();         โหลดจากเซิร์ฟเวอร์ (ถ้าโหลดไม่ได้ ใช้ค่าที่จำไว้ในเครื่อง)
 *   AppSettings.current();            ค่าที่ใช้อยู่ (เฉพาะกลุ่มที่แก้ได้)
 *   AppSettings.apply(saved);         ใช้ค่าที่เพิ่งบันทึก
 *   fillText('...{ประเภท}...', vars)  แทนค่าช่อง {ชื่อ} และตัดส่วน [ ... ] ที่มีช่องว่าง
 */
(() => {
  const C = window.APP_CONFIG;
  const CACHE = 'appSettings';
  const KEYS = ['SIGNER', 'STAFF', 'ORG', 'TEXT', 'TEXT_COOP', 'TYPE_PHRASE', 'PROGRAMS', 'MAIL'];
  const REPLACE_WHOLE = ['PROGRAMS'];       // แทนทั้งก้อน (ลบหลักสูตรได้)
  const clone = v => JSON.parse(JSON.stringify(v ?? null));
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const DEFAULTS = {};
  KEYS.forEach(k => { DEFAULTS[k] = clone(C[k]); });

  function apply(saved) {
    KEYS.forEach(k => {
      const def = clone(DEFAULTS[k]);
      const s = saved && saved[k];
      if (s === undefined || s === null) C[k] = def;
      else if (isObj(def) && isObj(s) && !REPLACE_WHOLE.includes(k)) C[k] = Object.assign(def, clone(s));
      else C[k] = clone(s);
    });
  }

  function current() {
    const o = {};
    KEYS.forEach(k => { o[k] = clone(C[k]); });
    return o;
  }

  function cached() {
    try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (_) { return null; }
  }

  function remember(saved) {
    try { localStorage.setItem(CACHE, JSON.stringify(saved || {})); } catch (_) {}
  }

  let saves = 0;
  async function load() {
    const before = saves;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(C.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'settings' }),
        signal: ctrl.signal,
      });
      clearTimeout(t);
      const j = await res.json();
      if (!j.ok) throw new Error(j.error);
      if (before !== saves) return true;
      remember(j.settings);
      apply(j.settings);
      return true;
    } catch (_) {
      return false; // ใช้ค่าที่จำไว้ในเครื่อง หรือค่าเริ่มต้น
    }
  }

  /** แทนค่า {ชื่อ} ด้วย vars[ชื่อ] / ส่วน [ ... ] ถูกตัดทิ้งถ้ามีช่องใดข้างในว่าง / ช่องที่ไม่รู้จักคงไว้ให้เห็น */
  function fillText(tpl, vars) {
    const has = k => Object.prototype.hasOwnProperty.call(vars, k);
    const blank = k => !String(vars[k] ?? '').replace(/<[^>]*>/g, '').trim();
    return String(tpl ?? '')
      .replace(/\[([^\[\]]*)\]/g, (m, inner) => {
        const keys = [...inner.matchAll(/\{([^{}]+)\}/g)].map(x => x[1]);
        return keys.some(k => !has(k) || blank(k)) ? '' : inner;
      })
      .replace(/\{([^{}]+)\}/g, (m, k) => (has(k) ? String(vars[k] ?? '') : m));
  }

  // คำอธิบายช่องแทนค่า (แสดงในหน้าตั้งค่า)
  const VARS = {
    letter: {
      'ประเภท': 'คำเรียกประเภท เช่น ฝึกงาน / ปฏิบัติงานสหกิจศึกษา',
      'หลักสูตร': 'ชื่อหลักสูตรที่นักศึกษาเลือก',
      'ชั่วโมง': 'จำนวนชั่วโมงของหลักสูตร',
      'ด้าน': 'ข้อความ "ฝึกงานด้าน" ของหลักสูตร',
      'คณะ': 'ชื่อคณะ/หน่วยงาน',
      'สถาบัน': 'ชื่อสถาบัน',
      'บริษัท': 'ชื่อบริษัท/หน่วยงานที่ไปฝึก',
      'ผู้รับ': 'ชื่อและตำแหน่งผู้รับหนังสือ',
      'ที่อยู่บริษัท': 'ที่อยู่บริษัทแบบเต็ม',
      'ตำแหน่งที่ฝึก': 'ตำแหน่งงานที่นักศึกษาไปฝึก',
      'จำนวน': 'จำนวนนักศึกษาในหนังสือ',
      'รายชื่อนักศึกษา': 'รายชื่อนักศึกษาทุกคน',
      'ช่วงวันที่': 'วันเริ่ม - วันสิ้นสุด',
      'วันเริ่ม': 'วันที่เริ่ม',
      'วันสิ้นสุด': 'วันที่สิ้นสุด',
      'ชื่อเจ้าหน้าที่': 'ชื่อเจ้าหน้าที่ผู้รับผิดชอบ',
      'โทรเจ้าหน้าที่': 'เบอร์โทรเจ้าหน้าที่',
      'อีเมลเจ้าหน้าที่': 'อีเมลเจ้าหน้าที่',
    },
    mail: {
      'ประเภท': 'คำเรียกประเภท',
      'บริษัท': 'ชื่อบริษัท/หน่วยงาน',
      'ผู้รับ': 'ชื่อและตำแหน่งผู้รับหนังสือ',
      'รายชื่อนักศึกษา': 'รายชื่อนักศึกษาในหนังสือ',
      'คณะ': 'ชื่อคณะ/หน่วยงาน',
      'สถาบัน': 'ชื่อสถาบัน',
      'ชื่อเจ้าหน้าที่': 'ชื่อเจ้าหน้าที่',
      'หน่วยงานเจ้าหน้าที่': 'งาน/หน่วยงานของเจ้าหน้าที่ (หลายบรรทัด)',
      'โทรเจ้าหน้าที่': 'เบอร์โทรเจ้าหน้าที่',
      'อีเมลเจ้าหน้าที่': 'อีเมลเจ้าหน้าที่',
    },
  };

  apply(cached());
  window.fillText = fillText;
  window.AppSettings = {
    load, current, VARS,
    apply: s => { saves++; remember(s); apply(s); },
    stored: () => cached() || {},          // ค่าที่บันทึกไว้จริง (ไม่รวมค่าเริ่มต้น)
    defaults: () => clone(DEFAULTS),
  };
})();
