// Núcleo del Control de producción: contexto, estado, carga de datos, sesión de registrador y utilidades compartidas.
import { ymd, dmy, addDays, pad, slotAt, docFecha, horarioAt, toNum, sha, MAQS } from './rules.js';
import { jornadaDe } from './rend.js';
import * as P from './prod.js';

export let X = null;                      // contexto inyectado por app.js
export const initCtrl = ctx => { X = ctx; };
export const st = () => X.S.cp || (X.S.cp = { tab: 'turno', fecha: null, h: null, ses: loadCpSes(), data: { h: [], a: [], m: [] }, reg: [], rend: [], open: null, f: null, af: null, dev: { per: 31, rows: null, busy: false, six: null }, flt: 'todos', tot: 'cur', unsub: [], loaded: '', cfg: null, pend: false });
export const clean = o => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' && !isFinite(v) ? null : v)));
export const esc = s => X.esc(s);
export const hid = (f, h, m) => `h_${f}_${h}_${m}`;
export const mid = (f, h) => `m_${f}_${h}`;

/* ---------- configuración ---------- */
export const cfg = () => { const c = st().cfg || {}; return { ...P.CP0, ...c, horas: { ...P.CP0.horas, ...(c.horas || {}) }, verde: X.RCFG().verde, amarillo: X.RCFG().amarillo }; };
export async function loadCfg() { try { st().cfg = (await X.store().get('config', 'cp')) || {}; } catch (e) { st().cfg = st().cfg || {}; } return st().cfg; }
export async function saveCfg(patch) { const c = { ...(st().cfg || {}), ...patch }; await X.store().set('config', 'cp', clean(c)); st().cfg = c; }
export const users = () => { const c = st().cfg || {}, saved = c.users || []; const base = P.USERS0.map(u => ({ ...u, ...(saved.find(s => s.id === u.id) || {}) })); saved.forEach(s => { if (!base.some(b => b.id === s.id)) base.push(s); }); return base; };
export const motivosCp = () => { const l = (st().cfg || {}).motivos; return Array.isArray(l) && l.length ? l : P.MOTIVOS_CP.slice(); };
export const hashClave = (id, pin) => sha('cp:' + id + ':' + pin);

/* ---------- sesión de registrador (clave de 4 dígitos que dura el turno) ---------- */
export function loadCpSes() { try { const s = JSON.parse(localStorage.getItem('cp_ses')); if (s && Date.now() < s.until) return s; } catch (e) { } return null; }
export function saveCpSes(s) { try { if (s) localStorage.setItem('cp_ses', JSON.stringify(s)); else localStorage.removeItem('cp_ses'); } catch (e) { } st().ses = s; }
export function expira(d) { const sl = slotAt(d), fin = P.finHorario(sl.fecha, sl.h); return fin.getTime() + 60 * 60000; }
export const quien = () => { const s = st().ses; return s ? s : (X.S.jefe ? { id: 'jefe', name: X.S.jefe.name, rol: 'jefe', t: '' } : null); };
export const puedeRegistrar = () => !!quien();
export const esJefe = () => !!X.S.jefe || (st().ses && st().ses.rol === 'jefe');
export const hoyDoc = () => slotAt(X.now());

/* ---------- carga de datos del día ---------- */
export function cpEnter() {
  const c = st(); c.ses = loadCpSes(); const hd = hoyDoc();
  if (!c.fecha) { c.fecha = hd.fecha; c.h = hd.h; }
  loadCfg().then(() => { if (X.S.view === 'cp') X.paint(); });
  suscribir();
}
export function suscribir() {
  const c = st(), key = c.fecha; if (c.loaded === key && c.unsub.length) return;
  c.unsub.forEach(u => { try { u(); } catch (e) { } }); c.unsub = []; c.loaded = key; c.data = { h: [], a: [], m: [] }; c.reg = []; c.rend = [];
  const rp = () => { if (X.S.view !== 'cp') return; const a = document.activeElement; if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.closest('#app')) { c.pend = true; return; } X.S._keep = true; X.paint(); };
  c.unsub.push(X.store().watch('produccion', [['fecha', '==', key]], rows => { if (c.fecha !== key) return; c.data = { h: rows.filter(r => r.tipo === 'h'), a: rows.filter(r => r.tipo === 'a'), m: rows.filter(r => r.tipo === 'm') }; c.cargado = true; rp(); }));
  c.unsub.push(X.store().watch('registros', [['fecha', '==', key]], rows => { if (c.fecha !== key) return; c.reg = rows; rp(); }));
  X.store().query('rendimiento', [['fecha', '==', key]]).then(r => { if (c.fecha === key) { c.rend = r; rp(); } }).catch(() => { });
}
export const flushPend = () => { const c = st(); if (c.pend && X.S.view === 'cp') { c.pend = false; X.S._keep = true; X.paint(); } };

/* ---------- consultas de datos ---------- */
export const hData = (m, h) => st().data.h.find(r => r.id === hid(st().fecha, h || st().h, m));
export const asnsMaq = (m, h) => st().data.a.filter(a => a.maq === m && a.h === (h || st().h));
export const asnsHorario = h => st().data.a.filter(a => a.h === h);
export const metaDe = h => st().data.m.find(r => r.id === mid(st().fecha, h)) || null;
export const rendCod = (m, h) => { const r = st().rend.find(x => x.maq === m && x.h === h && x.estado === 'prod'); return r ? String(r.codigo || '') : ''; };
export const rendDet = (m, h) => st().rend.find(x => x.maq === m && x.h === h && x.estado !== 'prod') || null;
export const fichaDet = (m, h) => st().reg.find(r => r.maq === m && r.horario === h && r.estado === 'stop') || null;
export const lastCod = m => { const c = st(); const a = c.data.a.filter(x => x.maq === m && x.cod && !x.anulado).sort((x, y) => String(y.at).localeCompare(String(x.at)))[0]; if (a) return a.cod; const hh = c.data.h.filter(x => x.maq === m && x.cod).sort((x, y) => String(y.at).localeCompare(String(x.at)))[0]; if (hh) return hh.cod; return rendCod(m, c.h) || (X.lastCodMaq ? X.lastCodMaq(m) : ''); };
export const vigenteMaq = (m, fecha) => P.vigente(st().cfg, m, fecha || st().fecha);

/* ---------- utilidades de pantalla ---------- */
export const k2 = k => k === 'mut' ? 'mut' : k;
export const pillE = e => { const x = P.ESTADO[e] || P.ESTADO.incompleto; return X.pill(x.k, x.t, x.i); };
export const pillC = e => { const x = P.estCump[e] || P.estCump.sin; return X.pill(x.k, x.t); };
export const colVar = k => k === 'ok' ? 'var(--ok)' : k === 'warn' ? 'var(--warn)' : k === 'bad' ? 'var(--bad)' : 'var(--muted)';
export const bgVar = k => k === 'ok' ? 'var(--ok-bg)' : k === 'warn' ? 'var(--warn-bg)' : k === 'bad' ? 'var(--bad-bg)' : 'var(--navy-tint)';
export const hLabel = h => ({ N: 'Noche', M: 'Mañana', T: 'Tarde' }[h] || h);
export const fechaOk = f => f <= hoyDoc().fecha;
export function descargarArchivo(bytes, nombre, tipo) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: tipo })); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }

/* ---------- Excel multi-hoja (sin plantilla) ---------- */
export function xlsxLibro(hojas) {
  const JS = globalThis.JSZip, z = new JS(), x = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  const col = i => { let s = '', n = i + 1; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
  const nm = hojas.map((h, i) => x(h.nombre).slice(0, 31));
  z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + hojas.map((h, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  z.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nm.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  z.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + hojas.map((h, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  z.file('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2A2670"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>');
  hojas.forEach((h, hi) => {
    const rows = h.filas.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => { const ref = col(ci) + (ri + 1); if (ri === 0) return `<c r="${ref}" t="inlineStr" s="1"><is><t xml:space="preserve">${x(v)}</t></is></c>`; if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"${h.dec && h.dec.includes(ci) ? ' s="2"' : ''}><v>${v}</v></c>`; if (v === null || v === undefined || v === '') return ''; return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`; }).join('')}</row>`).join('');
    z.file(`xl/worksheets/sheet${hi + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${(h.anchos || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData></worksheet>`);
  });
  return z.generateAsync({ type: 'uint8array' });
}
export const XLSX_T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/* ---------- totales del turno (también los usa la exportación) ---------- */
export const jornadaMeta = h => { const m = metaDe(h); return m && m.jor ? m.jor : null; };
export const horasDe = h => P.horasTurno(h, st().fecha, st().cfg, jornadaMeta(h));
export function totalesDe(h) {
  const rows = [], c = st(), cf = cfg();
  const meta = metaDe(h), horas = horasDe(h);
  P.LINEAS.forEach(m => {
    if (!vigenteMaq(m)) return;
    const her = hData(m, h), asns = asnsMaq(m, h);
    const t = P.totalMaq({ asns, her, uhFn: cod => X.uhOf(m, cod), largoFn: cod => X.largoDe(m, cod), horas, horasMap: meta && meta.horas ? meta.horas[m] : null, cfg: cf });
    rows.push({ maq: m, t, her, asns });
  });
  return { rows, horas, planta: plantaDe(rows) };
}
export function plantaDe(rows) {
  let u = 0, std = 0, racks = 0, n = 0, m = 0, stdM = 0, mOk = true, sinM = false;
  rows.forEach(r => {
    const t = r.t; racks += t.racks; u += t.u;
    if (t.m > 0) m += t.m; else if (t.u > 0) sinM = true;
    if (t.est !== 'cond' && t.std > 0) { std += t.std; n++; if (t.stdM > 0) stdM += t.stdM; else mOk = false; }
  });
  // Con tubos y rollos juntos las «unidades» no se pueden sumar: si todo tiene largo se compara en metros.
  const usaM = mOk && !sinM && stdM > 0 && n > 0;
  const pct = usaM ? m / stdM * 100 : std > 0 ? u / std * 100 : null; const cf = cfg();
  return { u, m: sinM ? null : m, std: std > 0 ? std : null, stdM: usaM ? stdM : null, usaM, racks, pct, n, est: pct === null ? 'sin' : pct >= cf.verde ? 'ok' : pct >= cf.amarillo ? 'aten' : 'crit' };
}
export function totalesDia() {
  const por = {}; let horas = 0;
  ['N', 'M', 'T'].forEach(h => {
    if (!asnsHorario(h).length && !st().data.h.some(x => x.h === h)) return;
    const d = totalesDe(h); horas += d.horas;
    d.rows.forEach(r => { const x = por[r.maq] || (por[r.maq] = { maq: r.maq, u: 0, m: 0, sinM: false, racks: 0, std: 0, stdM: 0, stdMok: true, tieneStd: false, cond: true, her: 0 });
      x.u += r.t.u; x.racks += r.t.racks; if (r.t.m > 0) x.m += r.t.m; else if (r.t.u > 0) x.sinM = true; if (r.t.std > 0) { x.std += r.t.std; x.tieneStd = true; if (r.t.stdM > 0) x.stdM += r.t.stdM; else x.stdMok = false; } if (r.t.est !== 'cond') x.cond = false; x.her += r.t.her || 0; if (r.t.usaM) x.mixto = true; });
  });
  const cf = cfg(), rows = Object.values(por).map(x => { const usaM = x.stdMok && !x.sinM && x.stdM > 0 && x.m > 0, pct = usaM ? x.m / x.stdM * 100 : x.std > 0 ? x.u / x.std * 100 : null; return { maq: x.maq, t: { u: x.u, m: x.sinM ? null : x.m, stdM: x.stdMok && x.stdM > 0 ? x.stdM : null, racks: x.racks, std: x.std > 0 ? x.std : null, pct, her: x.her, est: x.cond && !x.u ? 'cond' : x.std > 0 ? (pct >= cf.verde ? 'ok' : pct >= cf.amarillo ? 'aten' : 'crit') : x.u ? 'sinstd' : 'sin', cods: [], seg: [], tipos: {} } }; });
  rows.sort((a, b) => P.LINEAS.indexOf(a.maq) - P.LINEAS.indexOf(b.maq));
  return { rows, horas, planta: plantaDe(rows) };
}
