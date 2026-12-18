// Reglas puras del Control de producción (sin pantalla ni base de datos).
import { toNum, ymd, addDays, pad, HORARIOS } from './rules.js';
import { HORAS, jornadaDe } from './rend.js';

export const LINEAS = ['E30', 'E40', 'E51', 'E60', 'E70', 'E80', 'E90', 'E100', 'E110', 'E120', 'E130', 'E140', 'E150', 'E160', 'E170', 'E180'];
export const CP0 = { ventana: 20, crit: 60, aten: 80, horas: { T: 7, M: 8, N: 9, S: 5.5, E: 12 }, aviso: 10, tolRack: 20, verde: 95, amarillo: 85 };
export const TIPOS_ASN = [
  ['rack', 'Rack completo', 'Rack completo'],
  ['comp', 'Complemento del parcial recibido', 'Complemento'],
  ['cierre', 'Cierre de turno (parcial entregado)', 'Cierre de turno'],
  ['termino', 'Término de producción', 'Término'],
];
export const tipoTxt = (t, corto) => { const x = TIPOS_ASN.find(a => a[0] === t); return x ? (corto ? x[2] : x[1]) : '—'; };
export const ROLES = { jefe: 'Jefe de planta', sup: 'Supervisor', ayu: 'Ayudante', grua: 'Operador de grúa' };
export const USERS0 = [
  { id: 'mflores', name: 'Mauricio Flores', rol: 'jefe' }, { id: 'rorrego', name: 'Roberto Orrego', rol: 'sup' },
  { id: 'jalbornoz', name: 'Jonathan Albornóz', rol: 'ayu' }, { id: 'aarancibia', name: 'Ariel Arancibia', rol: 'grua' },
];
// Condiciones / motivos precargados: los 7 de Fichas + las del libro de Control de producción.
export const MOTIVOS_DEF = ['Mantención programada', 'Sin programa', 'Pruebas producción', 'Falta de personal', 'Falla eléctrica', 'Falla mecánica', 'Intervención de matricería',
  'Cambio de producto', 'Fuera de programa', 'Falta de material', 'Mantención preventiva', 'Detenida', 'Falla en abocardado', 'Falla sistema de calefacción',
  'Pruebas de material', 'Pruebas de herramental', 'Proceso de partida', 'Partida post mantención', 'No se recibe producción heredada'];

/* ---------- horario y cierre ---------- */
export const FIN_H = { N: 7, M: 15, T: 22 };
// Hora de término de la jornada (Date) del bloque (fecha del documento + horario).
export function finHorario(fecha, h) {
  const [y, m, d] = fecha.split('-').map(Number), x = new Date(y, m - 1, d, FIN_H[h], 0, 0, 0); return x;
}
// Aviso de ASN parcial de cierre: desde (ventana + aviso) min antes del término y hasta el término.
export function avisoCierre(now, fecha, h, cfg) {
  const fin = finHorario(fecha, h), ms = fin - now, mins = ms / 60000, c = { ...CP0, ...(cfg || {}) };
  const cierre = c.ventana, desde = cierre + c.aviso;
  if (mins > desde || mins < -60) return null;
  const quedan = Math.round(mins - cierre);
  return { quedan, hora: pad(new Date(fin.getTime() - cierre * 60000).getHours()) + ':' + pad(new Date(fin.getTime() - cierre * 60000).getMinutes()), pasado: quedan < 0 };
}
export const horasTurno = (h, fecha, cfg, jor) => { const c = { ...CP0, ...(cfg || {}) }; const j = jor || jornadaDe(h, fecha); return (c.horas && c.horas[j]) || HORAS[j] || 0; };

/* ---------- heredada ---------- */
export const stdVent = (uh, vent) => (uh > 0 && vent > 0 ? uh * vent / 60 : null);
export const ESTADO = {
  crit: { t: 'Crítica', k: 'bad', i: 'alert' }, aten: { t: 'Atención', k: 'warn', i: 'clock' }, ok: { t: 'Dentro', k: 'ok', i: 'check' },
  cond: { t: 'Condición operativa', k: 'mut' }, sinstd: { t: 'Sin estándar', k: 'mut' }, sinparcial: { t: 'Sin ASN parcial', k: 'mut' },
  incompleto: { t: 'Incompleta', k: 'mut' }, neg: { t: 'Revisar cantidades', k: 'warn', i: 'alert' },
};
// o: { parcial, contado, sinParcial, cond, uh, peso (g), vent, crit, aten }
export function calcHeredada(o) {
  const r = { sv: stdVent(o.uh, o.vent), her: null, pct: null, falta: null, faltaKg: null, est: '' };
  if (o.sinParcial) { r.her = 0; r.est = o.cond ? 'cond' : 'sinparcial'; return r; }
  const P = toNum(o.parcial), C = toNum(o.contado);
  if (isNaN(P) || isNaN(C)) { r.est = o.cond ? 'cond' : 'incompleto'; return r; }
  r.her = C - P;
  if (r.her < 0) { r.est = 'neg'; return r; }
  if (o.cond) { r.est = 'cond'; return r; }
  if (!(r.sv > 0)) { r.est = 'sinstd'; return r; }
  r.pct = r.her / r.sv * 100; r.falta = Math.max(0, r.sv - r.her); r.faltaKg = o.peso > 0 ? r.falta * o.peso / 1000 : null;
  r.est = r.pct < o.crit ? 'crit' : r.pct < o.aten ? 'aten' : 'ok';
  return r;
}
export const cuentaEnPromedio = est => ['crit', 'aten', 'ok'].includes(est);
// Promedio ponderado de Recibido % de un conjunto de heredadas ya calculadas (calc: {her, sv, est}).
export function promRecibido(rows) {
  let h = 0, s = 0, n = 0; rows.forEach(r => { if (r.calc && cuentaEnPromedio(r.calc.est)) { h += r.calc.her; s += r.calc.sv; n++; } });
  return { pct: s > 0 ? h / s * 100 : null, n, her: h, sv: s };
}

/* ---------- calculadora de rack ---------- */
export function calcRack(o) {
  const n = k => { const v = toNum(o[k]); return isNaN(v) ? 0 : v; };
  const a = n('paq'), b = n('upq'), c = n('patas'), d = n('alt');
  if (!(a > 0 && b > 0)) return 0;
  return a * b * (c > 0 ? c : 1) * (d > 0 ? d : 1);
}

/* ---------- ASN, segmentos, totales ---------- */
export const vivos = a => a.filter(x => !x.anulado);
export function codigosOrden(asns, codHer) {
  const seen = []; if (codHer) seen.push(codHer);
  vivos(asns).slice().sort((x, y) => String(x.at || '').localeCompare(String(y.at || ''))).forEach(a => { if (a.cod && !seen.includes(a.cod)) seen.push(a.cod); });
  return seen;
}
// Reparte las horas del turno entre los productos. horasMap: horas de cada producto menos el último (el resto va al último).
export function segmentos(cods, horas, horasMap, unidades) {
  if (!cods.length) return { seg: [], aviso: '' };
  if (cods.length === 1) return { seg: [{ cod: cods[0], h: horas }], aviso: '' };
  const hm = horasMap || {}, def = cods.slice(0, -1).some(c => toNum(hm[c]) > 0);
  if (!def) {
    const u = unidades || {}, top = cods.slice().sort((a, b) => (u[b] || 0) - (u[a] || 0))[0];
    return { seg: [{ cod: top, h: horas }], aviso: 'sinhoras', top };
  }
  let usado = 0, aviso = ''; const seg = cods.slice(0, -1).map(c => { const v = Math.max(0, toNum(hm[c]) || 0); usado += v; return { cod: c, h: v }; });
  let resto = horas - usado; if (resto < 0) { aviso = 'exceso'; resto = 0; }
  seg.push({ cod: cods[cods.length - 1], h: resto }); return { seg, aviso };
}
// Total de una máquina en el turno. asns: ASN del turno de esa máquina; her: heredada (o null);
// uhFn(cod) → u/h estándar del código en esa máquina (o null); horas del turno; horasMap.
export function totalMaq({ asns, her, uhFn, horas, horasMap, cfg }) {
  const A = vivos(asns), u = A.reduce((s, a) => s + (toNum(a.u) || 0), 0), cnt = A.length;
  const cods = codigosOrden(A, her && her.cod), porCod = {}; A.forEach(a => { if (a.cod) porCod[a.cod] = (porCod[a.cod] || 0) + (toNum(a.u) || 0); });
  const cond = !!(her && her.cond) && !A.length;
  const sg = segmentos(cods, horas, horasMap, porCod); let std = 0, faltaStd = false;
  sg.seg.forEach(s => { const uh = uhFn(s.cod); if (uh > 0) std += uh * s.h; else faltaStd = true; });
  const c = { ...CP0, ...(cfg || {}) };
  const pct = std > 0 ? u / std * 100 : null;
  const est = cond ? 'cond' : !A.length && !cods.length ? 'sin' : std > 0 ? (pct >= c.verde ? 'ok' : pct >= c.amarillo ? 'aten' : 'crit') : 'sinstd';
  const tipos = {}; A.forEach(a => { tipos[a.tp] = (tipos[a.tp] || 0) + 1; });
  return { u, racks: cnt, cods, seg: sg.seg, aviso: sg.aviso, top: sg.top, std: std > 0 ? std : null, faltaStd, pct, est, tipos, her: her ? (her.calc || {}).her ?? null : null, porCod };
}
export const estCump = { ok: { t: 'Cumple', k: 'ok' }, aten: { t: 'Atención', k: 'warn' }, crit: { t: 'Bajo', k: 'bad' }, cond: { t: 'Condición operativa', k: 'mut' }, sin: { t: 'Sin producción', k: 'mut' }, sinstd: { t: 'Sin estándar', k: 'mut' } };

/* ---------- alertas cruzadas (solo avisan) ---------- */
// ficha: ficha del código (o undefined); stdTiene: ¿hay estándar de esa máquina para ese código?
export function alertaMaqCod(cod, maq, ficha, stdTiene) {
  if (!cod) return null; if (!ficha && !stdTiene) return `El código ${cod} no está en el catálogo.`;
  if (stdTiene) return null; if (ficha && ficha.m && !ficha.m.includes(maq)) return `Según la ficha, el código ${cod} no se produce en ${maq} (opciones: ${ficha.m.join(', ')}).`;
  return null;
}
export function alertaCodRend(cod, rendCod) { return cod && rendCod && String(cod) !== String(rendCod) ? `El Reporte de rendimiento de esta máquina dice que se produce ${rendCod}, y aquí se ingresó ${cod}.` : null; }
// ASN ordenados por hora: ¿cambia de código sin un «Término de producción» antes? Devuelve {asnId: texto}.
export function alertasCodigoAsn(asns, codHer) {
  const out = {}; let exp = codHer || null;
  vivos(asns).slice().sort((x, y) => String(x.at || '').localeCompare(String(y.at || ''))).forEach(a => {
    if (exp && a.cod && a.cod !== exp) out[a.id] = `El código ${a.cod} es distinto de ${exp} (heredada/anterior) y no hubo «Término de producción» antes.`;
    if (a.tp === 'termino') exp = null; else if (!exp && a.cod) exp = a.cod;
  });
  return out;
}
export function alertaRack(a, ficha, tol) {
  if (a.tp !== 'rack' || !ficha || !(ficha.ur > 0)) return null; const u = toNum(a.u); if (!(u > 0)) return null;
  const d = Math.abs(u / ficha.ur - 1) * 100; return d > (tol || CP0.tolRack) ? `El rack tiene ${u} y el rack estándar de la ficha es ${ficha.ur} (${d.toFixed(0)}% de diferencia).` : null;
}
export function duplicados(asns) { const m = {}; vivos(asns).forEach(a => { const k = String(a.asn || '').trim(); if (k) (m[k] = m[k] || []).push(a.id); }); const o = {}; Object.values(m).forEach(v => { if (v.length > 1) v.forEach(i => { o[i] = true; }); }); return o; }

/* ---------- agregados para gráficos ---------- */
// Recibido % por máquina (ponderado) a partir de heredadas.
export function recibidoPorMaq(rows) {
  const m = {}; rows.forEach(r => { if (!r.calc || !cuentaEnPromedio(r.calc.est)) return; const x = m[r.maq] || (m[r.maq] = { her: 0, sv: 0, n: 0, falta: 0, faltaKg: 0 }); x.her += r.calc.her; x.sv += r.calc.sv; x.n++; x.falta += r.calc.falta || 0; x.faltaKg += r.calc.faltaKg || 0; });
  return Object.entries(m).map(([maq, x]) => ({ maq, ...x, pct: x.sv > 0 ? x.her / x.sv * 100 : null }));
}
export function colorEst(pct, c) { c = { ...CP0, ...(c || {}) }; return pct === null || pct === undefined ? 'mut' : pct < c.crit ? 'bad' : pct < c.aten ? 'warn' : 'ok'; }
export const fnum = (v, d = 0) => v === null || v === undefined || isNaN(v) ? '—' : Number(v).toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fpct = v => v === null || v === undefined || isNaN(v) ? '—' : fnum(v, 0) + '%';
// Cobertura de una línea: Completo si el día es posterior o igual a su fecha de vigencia.
export const vigente = (cfg, maq, fecha) => { const d = ((cfg && cfg.lineas) || {})[maq]; return !d || d <= fecha; };
export function mesesAtras(fecha, n) { const [y, m] = fecha.split('-').map(Number), out = []; for (let i = n - 1; i >= 0; i--) { const d = new Date(y, m - 1 - i, 1); out.push(d.getFullYear() + '-' + pad(d.getMonth() + 1)); } return out; }
export function diasAtras(fecha, n) { const out = []; for (let i = n - 1; i >= 0; i--) out.push(addDays(fecha, -i)); return out; }
