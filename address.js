/* ช่วยกรอกที่อยู่จากฐานข้อมูลจริง (thai-address.js: จังหวัด > อำเภอ/เขต > ตำบล/แขวง + รหัสไปรษณีย์)
 *
 *   ThaiAddress.ready()                     โหลดฐานข้อมูลแล้วหรือยัง
 *   ThaiAddress.suggest(field, text, ctx)   field = 'subdistrict' | 'district' | 'province' | 'postcode'
 *   ThaiAddress.check(a)                    '' = ตรงกับฐานข้อมูล, ไม่งั้นคืนข้อความแจ้งเตือน
 *   ThaiAddress.compose(a)                  ประกอบที่อยู่เต็ม 1 บรรทัด
 *   a = { addrNo, addrRoad, addrSoi, subdistrict, district, province, postcode }
 */
(() => {
  const BKK = 'กรุงเทพมหานคร';
  let rows = null;

  function all() {
    if (rows) return rows;
    const src = window.THAI_ADDRESS;
    if (!src) return [];
    rows = [];
    src.forEach(([p, ds]) => ds.forEach(([d, ss]) => ss.forEach(([s, z]) =>
      rows.push({ subdistrict: s, district: d, province: p, postcode: String(z) }))));
    return rows;
  }

  // ตัดคำนำหน้าและช่องว่าง เพื่อให้พิมพ์ "ต.บางพลีใหญ่" หรือ "อำเภอ เมือง" ก็ค้นเจอ
  const PREFIX = {
    subdistrict: /^(แขวง|ตำบล|ต\.)/,
    district: /^(เขต|อำเภอ|อ\.)/,
    province: /^(จังหวัด|จ\.)/,
    postcode: /^$/,
  };
  function clean(field, v) {
    let s = String(v ?? '').replace(/\s+/g, '');
    s = s.replace(PREFIX[field], '');
    if (field === 'province' && /^(กรุงเทพ|กทม)/.test(s)) s = BKK;
    return s;
  }

  function matches(r, ctx) {
    return ['subdistrict', 'district', 'province', 'postcode'].every(k => !ctx[k] || clean(k, r[k]) === clean(k, ctx[k]));
  }

  /** รายการแนะนำ: ตำบล/รหัสไปรษณีย์ → ชุดเต็ม, อำเภอ → อำเภอ+จังหวัด, จังหวัด → จังหวัด */
  function suggest(field, text, ctx = {}, limit = 8) {
    const q = clean(field, text);
    if (!q) return [];
    const list = all();
    const keyOf = {
      subdistrict: r => r.subdistrict + '|' + r.district + '|' + r.province + '|' + r.postcode,
      postcode: r => r.subdistrict + '|' + r.district + '|' + r.province + '|' + r.postcode,
      district: r => r.district + '|' + r.province,
      province: r => r.province,
    }[field];

    // ช่องอื่นที่กรอกไว้แล้วใช้กรองผลลัพธ์ (ถ้ากรองแล้วไม่เหลือ ก็ไม่กรอง)
    const others = {};
    ['subdistrict', 'district', 'province', 'postcode'].forEach(k => {
      if (k !== field && ctx[k] && (field === 'subdistrict' || field === 'postcode' || k === 'province' && field === 'district')) others[k] = ctx[k];
    });

    const score = r => {
      const v = clean(field, r[field]);
      return v.startsWith(q) ? 0 : v.includes(q) ? 1 : -1;
    };
    let hits = list.map(r => ({ r, s: score(r) })).filter(x => x.s >= 0);
    if (Object.keys(others).length) {
      const narrowed = hits.filter(x => matches(x.r, others));
      if (narrowed.length) hits = narrowed;
    }
    hits.sort((a, b) => a.s - b.s || a.r[field].length - b.r[field].length || a.r[field].localeCompare(b.r[field], 'th'));

    const seen = new Set();
    const out = [];
    for (const { r } of hits) {
      const k = keyOf(r);
      if (seen.has(k)) continue;
      seen.add(k);
      const pick = field === 'province' ? { province: r.province }
        : field === 'district' ? { district: r.district, province: r.province }
          : { subdistrict: r.subdistrict, district: r.district, province: r.province, postcode: r.postcode };
      out.push(pick);
      if (out.length >= limit) break;
    }
    return out;
  }

  /** ข้อความสำหรับแสดงในรายการแนะนำ */
  function label(pick) {
    const bkk = pick.province === BKK;
    return [
      pick.subdistrict && (bkk ? 'แขวง' : 'ตำบล') + pick.subdistrict,
      pick.district && (bkk ? 'เขต' : 'อำเภอ') + pick.district,
      pick.province && (bkk ? pick.province : 'จังหวัด' + pick.province),
      pick.postcode,
    ].filter(Boolean).join(' › ');
  }

  /** ตรวจว่า ตำบล-อำเภอ-จังหวัด-รหัสไปรษณีย์ เข้ากันตามฐานข้อมูล */
  function check(a) {
    const list = all();
    if (!list.length) return '';
    const ctx = { subdistrict: a.subdistrict, district: a.district, province: a.province, postcode: a.postcode };
    if (!ctx.subdistrict || !ctx.district || !ctx.province || !ctx.postcode) return '';
    if (list.some(r => matches(r, ctx))) return '';
    if (!list.some(r => clean('province', r.province) === clean('province', ctx.province))) return 'ไม่พบจังหวัดนี้';
    if (!list.some(r => matches(r, { district: ctx.district, province: ctx.province }))) return 'ไม่พบเขต/อำเภอนี้ในจังหวัดที่เลือก';
    if (!list.some(r => matches(r, { subdistrict: ctx.subdistrict, district: ctx.district, province: ctx.province }))) return 'ไม่พบแขวง/ตำบลนี้ในเขต/อำเภอที่เลือก';
    return 'รหัสไปรษณีย์ไม่ตรงกับแขวง/ตำบลที่เลือก';
  }

  /** ชื่อตามฐานข้อมูล (กรณีพิมพ์ "กทม" หรือมีคำนำหน้า) */
  function canonical(a) {
    const ctx = { subdistrict: a.subdistrict, district: a.district, province: a.province, postcode: a.postcode };
    const r = all().find(x => matches(x, ctx));
    return r ? { ...a, subdistrict: r.subdistrict, district: r.district, province: r.province, postcode: r.postcode } : a;
  }

  function compose(a) {
    const strip = (v, re) => String(v ?? '').trim().replace(re, '').trim();
    const x = canonical(a);
    const bkk = clean('province', x.province) === BKK;
    const soi = strip(x.addrSoi, /^(ซอย|ซ\.)\s*/);
    const road = strip(x.addrRoad, /^(ถนน|ถ\.)\s*/);
    const sub = strip(x.subdistrict, PREFIX.subdistrict);
    const dist = strip(x.district, PREFIX.district);
    const prov = bkk ? BKK : strip(x.province, PREFIX.province);
    return [
      String(x.addrNo ?? '').trim(),
      soi && 'ซอย' + soi,
      road && 'ถนน' + road,
      sub && (bkk ? 'แขวง' : 'ตำบล') + sub,
      dist && (bkk ? 'เขต' : 'อำเภอ') + dist,
      prov && (bkk ? BKK : 'จังหวัด' + prov),
      String(x.postcode ?? '').trim(),
    ].filter(Boolean).join(' ');
  }

  window.ThaiAddress = { ready: () => all().length > 0, suggest, label, check, canonical, compose };
})();
