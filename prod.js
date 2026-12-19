// Reglas puras del Control de producción (sin pantalla ni base de datos).
import { toNum, ymd, addDays, pad, HORARIOS } from './rules.js';
import { HORAS, jornadaDe, CON_ROLLOS, ROLLO_SOLO } from './rend.js';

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
// Condiciones / motivos de Fichas y Reporte de rendimiento (lista general).
export const MOTIVOS_DEF = ['Mantención programada', 'Sin programa', 'Pruebas producción', 'Falta de personal', 'Falla eléctrica', 'Falla mecánica', 'Intervención de matricería'];
// Motivos propios del Control de producción (aparte de los de Fichas). «Producción normal» es la opción fija por defecto.
export const MOTIVOS_CP = ['Fuera de programa', 'Falta de personal', 'Cambio de producto', 'Cambio de rack', 'Línea detenida'];
export const NORMAL = 'Producción normal';
// Presentación de lo contado: rack o pallet de tubos, rollos sueltos o pallet de rollos. Siempre se cuentan unidades (tubos o rollos); los metros se calculan con el largo.
export const FORMATOS = [['rack', 'Rack o pallet de tubos', 'Rack / pallet'], ['rollo', 'Rollos por unidad', 'Rollos'], ['pallet', 'Pallet de rollos', 'Pallet de rollos']];
export const fmtTxt = (f, corto) => { const x = FORMATOS.find(a => a[0] === f); return x ? (corto ? x[2] : x[1]) : 'Rack / pallet'; };
export const esRollo = f => f === 'rollo' || f === 'pallet';
export const formatosDe = maq => ROLLO_SOLO.includes(maq) ? ['rollo', 'pallet'] : CON_ROLLOS.includes(maq) ? ['rack', 'rollo', 'pallet'] : ['rack'];
// Nombre del tipo «completo» según lo que se cuenta.
export const nombreCompleto = f => f === 'pallet' ? 'Pallet completo' : f === 'rollo' ? 'Rollo(s) completo(s)' : 'Rack completo';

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

/* ---------- calculadora de presentación (rack / pallet) ---------- */
// modo 'gr' (a granel): a = tubos por pata (hacia el lado), b = filas apiladas (hacia arriba), c = tubos sueltos → a·b + c.
// modo 'emp' (empaquetado): a = unidades por paquete, b = paquetes por pata, c = filas hacia arriba, d = paquetes sueltos → a·(b·c + d).
export function calcPres(o) {
  const n = v => { const x = toNum(v); return isNaN(x) ? 0 : x; };
  if (o.modo === 'emp') { const e = o.emp || {}, a = n(e.a), b = n(e.b), c = n(e.c), d = n(e.d); if (!(a > 0)) return 0; return a * (b * c + d); }
  const g = o.gr || {}, a = n(g.a), b = n(g.b), c = n(g.c); return a * b + c;
}
export const metros = (u, largo) => { const x = toNum(u), l = toNum(largo); return x > 0 && l > 0 ? x * l : null; };
export const esEntero = v => { const x = toNum(v); return !isNaN(x) && Math.abs(x - Math.round(x)) < 1e-9; };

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
// uhFn(cod) → u/h estándar del código en esa máquina (o null); largoFn(cod) → largo en metros (o 0); horas del turno; horasMap.
// u = unidades contadas (tubos o rollos). m = metros (u × largo), para comparar productos distintos con la misma vara.
export function totalMaq({ asns, her, uhFn, largoFn, horas, horasMap, cfg }) {
  const lf = largoFn || (() => 0);
  const A = vivos(asns), u = A.reduce((s, a) => s + (toNum(a.u) || 0), 0), cnt = A.length;
  const mA = a => { const x = toNum(a.m); if (x > 0) return x; const l = lf(a.cod); return l > 0 ? (toNum(a.u) || 0) * l : null; };
  const sinLargo = A.some(a => !(mA(a) > 0));
  const m = A.length && !sinLargo ? A.reduce((s, a) => s + mA(a), 0) : (A.length ? null : 0);
  const cods = codigosOrden(A, her && her.cod), porCod = {}; A.forEach(a => { if (a.cod) porCod[a.cod] = (porCod[a.cod] || 0) + (toNum(a.u) || 0); });
  const cond = !!(her && her.cond) && !A.length;
  const sg = segmentos(cods, horas, horasMap, porCod); let std = 0, stdM = 0, faltaStd = false, faltaLargo = false;
  sg.seg.forEach(s => { const uh = uhFn(s.cod); if (uh > 0) { std += uh * s.h; const l = lf(s.cod); if (l > 0) stdM += uh * s.h * l; else faltaLargo = true; } else faltaStd = true; });
  const c = { ...CP0, ...(cfg || {}) };
  // Si todo tiene largo se compara en metros (tubos y rollos no se pueden sumar como «unidades»); con un solo producto da lo mismo.
  const usaM = !faltaLargo && !sinLargo && stdM > 0 && m > 0;
  const pct = usaM ? m / stdM * 100 : std > 0 ? u / std * 100 : null;
  const est = cond ? 'cond' : !A.length && !cods.length ? 'sin' : std > 0 ? (pct >= c.verde ? 'ok' : pct >= c.amarillo ? 'aten' : 'crit') : 'sinstd';
  const tipos = {}; A.forEach(a => { tipos[a.tp] = (tipos[a.tp] || 0) + 1; });
  return { u, m, racks: cnt, cods, seg: sg.seg, aviso: sg.aviso, top: sg.top, std: std > 0 ? std : null, stdM: stdM > 0 && !faltaLargo ? stdM : null, usaM, faltaStd, pct, est, tipos, her: her ? (her.calc || {}).her ?? null : null, porCod };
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
// Cantidad fuera de rango (solo avisa). o: {u, tp, fmt, ficha, uh, horas, tol}. Revisa TODOS los tipos y presentaciones.
export function alertaCantidad(o) {
  const out = [], u = toNum(o.u), tol = o.tol || CP0.tolRack; if (!(u > 0)) return out;
  if (!esEntero(u)) out.push(`La cantidad ${u} no es un número entero (se cuentan unidades completas).`);
  const ur = o.fmt === 'rack' && o.ficha && o.ficha.ur > 0 ? o.ficha.ur : 0;
  if (ur) {
    const d = (u / ur - 1) * 100;
    if (o.tp === 'rack' && Math.abs(d) > tol) out.push(`El rack completo tiene ${u} y el estándar de la ficha es ${ur} (${d > 0 ? '+' : ''}${d.toFixed(0)}%).`);
    else if (o.tp !== 'rack' && d > tol) out.push(`La cantidad ${u} supera el rack estándar de la ficha (${ur}) en ${d.toFixed(0)}%: un parcial no debería pasar un rack completo.`);
  }
  if (o.uh > 0 && o.horas > 0 && u > o.uh * o.horas * 1.25) out.push(`La cantidad ${u} es mayor a lo que la máquina produce en todo el turno según el estándar (${Math.round(o.uh * o.horas)}).`);
  return out;
}
// Heredada: contado y parcial frente al rack estándar. o: {parcial, contado, ficha, fmt, tol}
export function alertaHeredada(o) {
  const out = [], tol = o.tol || CP0.tolRack, ur = o.fmt === 'rack' && o.ficha && o.ficha.ur > 0 ? o.ficha.ur : 0; if (!ur) return out;
  const C = toNum(o.contado), Pp = toNum(o.parcial);
  if (C > ur * (1 + tol / 100)) out.push(`El contado (${C}) supera el rack estándar de la ficha (${ur}) en ${((C / ur - 1) * 100).toFixed(0)}%.`);
  if (Pp > ur * (1 + tol / 100)) out.push(`El ASN parcial (${Pp}) supera el rack estándar de la ficha (${ur}).`);
  return out;
}
// Presentación contra el tipo de producto. tipo: 'tubo' | 'tira' | 'rollo'
export function alertaFormato(o) {
  const out = [];
  if (o.fmt === 'rack' && o.tipo === 'rollo') out.push('El producto es un rollo y marcaste «Rack o pallet de tubos».');
  if (esRollo(o.fmt) && (o.tipo === 'tubo' || o.tipo === 'tira')) out.push('El producto parece un tubo o tira y marcaste rollos.');
  return out;
}
// Secuencia del ASN en la máquina. o: {tp, her, previos (ASN vivos de la máquina en el horario), now, fecha, h}
export function alertaSecuencia(o) {
  const out = [], pr = o.previos || [];
  if (o.tp === 'comp' && !(o.her && !o.her.sinP && !o.her.cond) && !pr.length) out.push('Registras un Complemento pero esta máquina no tiene heredada (parcial recibido) en este horario.');
  if (o.tp === 'cierre' && pr.some(a => a.tp === 'cierre')) out.push('Esta máquina ya tiene un «Cierre de turno» en este horario.');
  if (o.tp === 'cierre' && o.now && o.fecha && o.h) { const q = (finHorario(o.fecha, o.h) - o.now) / 60000; if (q > 120) out.push(`Todavía faltan ${Math.round(q / 60)} h para el cierre del turno.`); }
  return out;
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
