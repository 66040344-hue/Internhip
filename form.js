/* หน้าฟอร์มนักศึกษา: เข้าสู่ระบบด้วย Google (อีเมล KMITL) แล้วกรอกข้อมูลส่งเข้าชีท
 * - รหัสนักศึกษาดึงจากเลข 8 หลักของอีเมล และอีเมลมาจากบัญชีที่เข้าสู่ระบบ (แก้ไม่ได้)
 * - ส่งได้ 1 ครั้งต่อ 1 รอบ (เซิร์ฟเวอร์ตรวจซ้ำทุกครั้ง) ถ้าต้องแก้ไขให้เจ้าหน้าที่ลบแถวเดิมในหน้าเจ้าหน้าที่
 * - เซิร์ฟเวอร์ตรวจ ID token ของ Google เอง ไม่เชื่อรหัส/อีเมลที่หน้าเว็บส่งมา
 */
(async () => {
  const C = window.APP_CONFIG;
  const TOKEN_KEY = 'student-id-token';
  const DRAFT_PREFIX = 'internship-request-draft:';
  const $ = id => document.getElementById(id);
  const domain = String(C.EMAIL_DOMAIN || 'kmitl.ac.th').toLowerCase();
  const EMAIL_RE = new RegExp('^(\\d{8})@' + domain.replace(/\./g, '\\.') + '$');

  await window.AppSettings.load();
  $('org-name').textContent = `${C.ORG.name} ${C.ORG.institution || ''}`;

  let rf = null;
  let me = null;      // { email, studentId }
  let token = '';

  /* ---------- ตัวช่วย ---------- */
  function decodeJwt(t) {
    try {
      const b = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(decodeURIComponent(atob(b).split('').map(c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')));
    } catch (_) { return null; }
  }

  function show(which) {
    $('gate').hidden = which !== 'gate';
    $('submitted').hidden = which !== 'submitted';
    $('student-wrap').hidden = which !== 'form';
    $('done').hidden = which !== 'done';
  }

  const errText = m => (m === 'LOGIN_REQUIRED' ? 'เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบอีกครั้ง' : m);

  async function call(action, extra = {}) {
    const res = await fetch(C.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, idToken: token, ...extra }),
    });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error);
    return j;
  }

  function signOut(message) {
    sessionStorage.removeItem(TOKEN_KEY);
    token = ''; me = null;
    if (window.google && google.accounts) google.accounts.id.disableAutoSelect();
    show('gate');
    $('gate-err').textContent = message || '';
    renderButton();
  }

  /* ---------- เข้าสู่ระบบ ---------- */
  function waitForGoogle() {
    return new Promise((ok, fail) => {
      let n = 0;
      const t = setInterval(() => {
        if (window.google && google.accounts && google.accounts.id) { clearInterval(t); ok(); }
        else if (++n > 100) { clearInterval(t); fail(new Error('โหลดระบบเข้าสู่ระบบของ Google ไม่ได้ ตรวจอินเทอร์เน็ตแล้วรีเฟรชหน้า')); }
      }, 100);
    });
  }

  let gsiReady = false;
  async function renderButton() {
    try {
      await waitForGoogle();
      if (!gsiReady) {
        google.accounts.id.initialize({
          client_id: C.GOOGLE_CLIENT_ID,
          callback: r => onCredential(r.credential),
          hd: domain,                 // แนะนำให้เลือกบัญชีของโดเมนนี้ (การบังคับจริงอยู่ที่เซิร์ฟเวอร์)
          auto_select: false,
          cancel_on_tap_outside: true,
        });
        gsiReady = true;
      }
      $('g-button').textContent = '';
      google.accounts.id.renderButton($('g-button'), { theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', locale: 'th' });
    } catch (e) {
      $('gate-err').textContent = e.message;
    }
  }

  async function onCredential(credential) {
    $('gate-err').textContent = '';
    const p = decodeJwt(credential);
    const m = EMAIL_RE.exec(String((p && p.email) || '').toLowerCase());
    if (!m) {
      $('gate-err').textContent = `ใช้ได้เฉพาะอีเมลนักศึกษา รหัส 8 หลัก@${domain} เท่านั้น (บัญชีที่เลือก: ${(p && p.email) || 'ไม่ทราบ'})`;
      return;
    }
    token = credential;
    try {
      await enter();
      sessionStorage.setItem(TOKEN_KEY, credential);
    } catch (err) {
      signOut(errText(err.message));
    }
  }

  // ถามเซิร์ฟเวอร์ว่าบัญชีนี้ส่งในรอบนี้แล้วหรือยัง (เซิร์ฟเวอร์ตรวจโทเคนและอีเมลด้วย)
  async function enter() {
    const j = await call('myStatus');
    me = { email: j.email, studentId: j.studentId };
    if (j.submitted) {
      $('who-submitted').innerHTML = '';
      $('who-submitted').append(`เข้าสู่ระบบเป็น ${me.email}`);
      show('submitted');
      return;
    }
    buildForm();
    show('form');
  }

  /* ---------- ฟอร์ม ---------- */
  function buildForm() {
    $('who').textContent = `เข้าสู่ระบบเป็น ${me.email}`;
    const draftKey = DRAFT_PREFIX + me.email;
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(draftKey) || 'null'); } catch (_) {}

    $('student-form').textContent = '';
    rf = RequestForm($('student-form'), {
      id: 'st',
      preview: false,
      submitLabel: 'ส่งคำขอหนังสือส่งตัว',
      // บันทึกร่างไว้ในเครื่อง เผื่อปิดหน้าไปก่อนส่ง
      onChange: v => { try { localStorage.setItem(draftKey, JSON.stringify(v)); } catch (_) {} },
      onSubmit: async (data, v, honeypot) => {
        try {
          await call('submit', { data, hp: honeypot });
        } catch (err) {
          if (err.message === 'LOGIN_REQUIRED') { signOut(errText(err.message)); return; }
          throw err;
        }
        localStorage.removeItem(draftKey);
        $('done-who').textContent = `คำขอ${v.type}ของ ${v.title}${v.name} ที่ ${v.companyName} ถึงเจ้าหน้าที่แล้ว`;
        $('done-mail').textContent = `ส่งไปที่ ${v.companyEmail} และสำเนาถึง ${me.email}`;
        show('done');
        $('done').focus();
        window.scrollTo(0, 0);
      },
    });
    rf.setIdentity(me);
    if (draft) rf.setValues(draft);
  }

  document.querySelectorAll('[data-logout]').forEach(b => b.addEventListener('click', () => signOut('')));

  /* ---------- เริ่มต้น ---------- */
  if (!C.GOOGLE_CLIENT_ID) {
    show('gate');
    $('g-button').innerHTML = '<p class="gate-notice">ยังไม่ได้ตั้งค่า GOOGLE_CLIENT_ID ใน config.js (ดูขั้นตอนใน README หัวข้อ "เข้าสู่ระบบนักศึกษา")</p>';
    return;
  }

  // กลับมาเปิดหน้าใหม่ภายใน 1 ชั่วโมง ใช้โทเคนเดิมได้ ไม่ต้องเลือกบัญชีซ้ำ
  const saved = sessionStorage.getItem(TOKEN_KEY);
  const p = saved && decodeJwt(saved);
  if (p && p.exp * 1000 > Date.now() + 60000) {
    token = saved;
    try { await enter(); return; } catch (_) { signOut(''); return; }
  }
  signOut('');
})();
