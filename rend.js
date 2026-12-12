// Reglas puras del Reporte de rendimiento (sin pantalla ni base de datos).
import { MAQS, toNum } from './rules.js';

export const JORNADAS = [['T', 'Tarde', 7], ['M', 'Mañana', 8], ['N', 'Noche', 9], ['S', 'Mañana sábado', 5.5], ['E', 'Especial', 12]];
export const HORAS = Object.fromEntries(JORNADAS.map(j => [j[0], j[2]]));
// Hebras por máquina (nombres como en la planilla de cálculo de rendimientos)
export const HEBRAS = { E30: ['A', 'B'], E51: ['A', 'B'], E150: ['A', 'B'], E160: ['1', '2', '3', '4'], E170: ['1', '2', '3', '4'] };
export const hebrasDe = m => HEBRAS[m] || [''];
export const CON_ROLLOS = ['E100', 'E150'];
export const SEMAFORO0 = { verde: 95, amarillo: 85, sobre: 2, sobreRojo: 5, guard: 30 };
export const MUESTRA_MAQS = ['E80', 'E100', 'E120', 'E130', 'E150'];
export const ROLLO_SOLO = ['E120'];
// Largo nominal (m) que aparece en el nombre del producto; 0 si no lo trae.
export function largoNom(nombre) { const ms = [...String(nombre || '').matchAll(/(\d+(?:[.,]\d+)?)\s*(?:m|mt|mts|metros?)\b/gi)].map(x => parseFloat(x[1].replace(',', '.'))); return ms.length ? ms[ms.length - 1] : 0; }

// "E 50", "e 130", "E51" → "E51". E50 y E51 son la misma máquina (se guarda como E51, que es la de la app).
export function normMaq(s) {
  const x = String(s || '').replace(/\s+/g, '').toUpperCase(), m = /^E(\d+)$/.exec(x); if (!m) return null;
  const n = m[1] === '50' ? '51' : m[1]; return MAQS.includes('E' + n) ? 'E' + n : null;
}
// Jornada que corresponde: horario del operador, o sábado en la mañana (5,5 h). 'E' (especial) se elige a mano.
export function jornadaDe(h, fecha) {
  if (h === 'M' && fecha) { const [y, m, d] = fecha.split('-').map(Number); if (new Date(y, m - 1, d).getDay() === 6) return 'S'; }
  return h;
}
// Convierte lo pegado desde Excel (ItemCode, Maq, StdValue, SWeight1, ItemName) en estándar utilizable.
export function parseEstandar(txt) {
  const std = {}, nom = {}, problemas = []; let filas = 0;
  String(txt || '').split(/\r?\n/).forEach((ln, i) => {
    if (!ln.trim()) return; const c = ln.split('\t').map(x => x.trim());
    if (/^itemcode$/i.test(c[0])) return; if (c.length < 4) { problemas.push(`Línea ${i + 1}: faltan columnas`); return; }
    const cod = c[0].replace(/\.0+$/, ''), maq = normMaq(c[1]), kh = toNum(c[2]), pw = toNum(c[3]), name = c[4] || ''; filas++;
    if (!/^\d+$/.test(cod)) { problemas.push(`Código «${c[0]}» no es numérico`); return; }
    if (name) nom[cod] = name;
    if (!maq) { problemas.push(`Código ${cod}: máquina «${c[1]}» no se reconoce (revisar en el Excel)`); return; }
    if (!(kh > 0)) return; // estándar 0 = esa máquina no produce ese código
    if (!(pw > 0)) { problemas.push(`Código ${cod} en ${maq}: falta el peso estándar`); return; }
    const m = std[maq] || (std[maq] = {}), es50 = /^e0*50$/i.test(c[1].replace(/\s+/g, ''));
    if (m[cod]) {
      const ex = m[cod], dif = ex[0] !== kh || ex[1] !== pw;
      if (ex.s50 && !es50) { if (dif) problemas.push(`Código ${cod}: E50 dice ${ex[0]} kg/h y E51 dice ${kh} kg/h (se usa el de E51)`); m[cod] = [kh, pw]; }
      else if (dif) problemas.push(es50 ? `Código ${cod}: E50 dice ${kh} kg/h y E51 dice ${ex[0]} kg/h (se usa el de E51)` : `Código ${cod} repetido en ${maq} con valores distintos (se usa el primero)`);
      return;
    }
    m[cod] = [kh, pw]; if (es50) Object.defineProperty(m[cod], 's50', { value: true, enumerable: false });
  });
  // Un mismo código debe pesar lo mismo en todas las máquinas
  const pesos = {}; Object.entries(std).forEach(([mq, m]) => Object.entries(m).forEach(([cd, v]) => { (pesos[cd] = pesos[cd] || {})[v[1]] = (pesos[cd][v[1]] || []).concat(mq); }));
  Object.entries(pesos).forEach(([cd, o]) => { const ks = Object.keys(o); if (ks.length > 1) problemas.push(`Código ${cd}: el peso estándar es distinto según la máquina (${ks.map(k => k + ' g en ' + o[k].join('/')).join('; ')})`); });
  return { std, nom, problemas, filas };
}
// Compara un estándar nuevo con el actual: qué se agrega, qué cambia (kg/h o peso) y qué deja de existir.
export function diffEstandar(ant, nue) {
  const out = { nuevos: 0, quitados: 0, kh: [], pw: [], grandes: [] }; ant = ant || {}; nue = nue || {};
  Object.keys(nue).forEach(mq => Object.keys(nue[mq]).forEach(cd => { const b = nue[mq][cd], a = ant[mq] && ant[mq][cd];
    if (!a) { out.nuevos++; return; }
    if (a[0] !== b[0]) out.kh.push(`${mq} · ${cd}: ${a[0]} → ${b[0]} kg/h`);
    if (a[1] !== b[1]) { out.pw.push(`${mq} · ${cd}: ${a[1]} → ${b[1]} g`); if (Math.abs(b[1] / a[1] - 1) > 0.25) out.grandes.push(`${mq} · ${cd}: peso ${a[1]} → ${b[1]} g`); } }));
  Object.keys(ant).forEach(mq => Object.keys(ant[mq]).forEach(cd => { if (!(nue[mq] && nue[mq][cd])) out.quitados++; }));
  return out;
}
// Tipo de producto: 'tubo' (u/h), 'tira' (u/h) o 'rollo' (r/h y m/h; el peso estándar es por metro). Solo E100 y E150 hacen rollos.
export function tipoProd(maq, nombre) {
  const n = String(nombre || ''), largo = largoNom(n);
  if (ROLLO_SOLO.includes(maq)) return { tipo: 'rollo', largo: largo >= 5 ? largo : 0 };
  if (!CON_ROLLOS.includes(maq)) return { tipo: 'tubo', largo };
  if (/\btira\b/i.test(n)) return { tipo: 'tira', largo };
  if (/rollo|ca[ñn]eria/i.test(n) || largo >= 25) return { tipo: 'rollo', largo: largo >= 5 ? largo : 0 };
  return { tipo: 'tubo', largo };
}
export const hrsLabel = h => String(h).replace('.', ',');
// Estándar expresado en unidades por hora y por turno. s = [kg/h, peso g] (en rollos el peso es por metro).
export function stdUnidades(tipo, largo, s) {
  if (!s) return null; const [kh, pw] = s;
  if (tipo === 'rollo') { const mh = kh * 1000 / pw, rh = largo > 0 ? mh / largo : null; return { kh, pw, uh: rh, mh, rh, etiqueta: 'rollos', u: 'r/h' }; }
  const uh = kh * 1000 / pw; return { kh, pw, uh, etiqueta: tipo === 'tira' ? 'tiras' : 'unidades', u: 'u/h' };
}
// Una hebra: ver calcHebra.
// o = { t: segundos, p: gramos, lm: largo de la muestra (mm), modo: 'c' completo | 's' muestra, tmod: 'm' tiempo de 1 m | 'r' del rollo completo }.
// Tubos/tiras: peso real = Pm·Ln/Lm (muestra) o P (completo). Rollos: g/m = Pm·1000/Lm (muestra) o P/largo (rollo completo).
export function calcHebra(tipo, largo, o, pesoStd) {
  o = o || {}; const T = toNum(o.t), P = toNum(o.p), mu = o.modo === 's', Lm = toNum(o.lm); if (!(T > 0) || !(P > 0)) return null; if (mu && !(Lm > 0)) return null;
  let q;
  if (tipo === 'rollo') { if (!(largo > 0)) return null; const gm = mu ? P * 1000 / Lm : P / largo; let mh, rh; if (o.tmod === 'r') { rh = 3600 / T; mh = rh * largo; } else { mh = 3600 / T; rh = mh / largo; } q = { mh, rh, uh: rh, kh: mh * gm / 1000, peso: gm, pesoU: gm * largo }; }
  else { if (mu && !(largo > 0)) return null; const pu = mu ? P * largo * 1000 / Lm : P, teq = mu ? T * largo * 1000 / Lm : T, uh = 3600 / teq; q = { uh, kh: uh * pu / 1000, peso: pu, pesoU: pu, teq }; }
  q.sobre = pesoStd > 0 ? (q.peso / pesoStd - 1) * 100 : null; return q;
}
// Eficiencia (pct) = u/h reales ÷ u/h estándar (rollos: r/h). El peso solo interviene en el sobrepeso y en kg/h (informativo).
// Máquina completa: suma de hebras activas (u/h, k/h, m/h); sobrepeso = promedio de las hebras (criterio de la planilla).
export function calcMaq({ maq, tipo, largo, modo, tmod, hebras, std }) {
  const hs = hebrasDe(maq), act = []; let falta = 0;
  hs.forEach((_, i) => { const x = (hebras || [])[i] || {}; if (x.off) return; const r = calcHebra(tipo, largo, { t: x.t, p: x.p, lm: x.lm, modo, tmod }, std ? std[1] : 0); if (r) act.push(r); else falta++; });
  const sum = k => act.reduce((a, r) => a + (r[k] || 0), 0), so = act.filter(r => r.sobre !== null).map(r => r.sobre);
  const kh = sum('kh'), n = hs.length;
  return { nAct: act.length, falta, ok: falta === 0 && act.length > 0, uh: sum('uh'), kh, mh: tipo === 'rollo' ? sum('mh') : null, rh: tipo === 'rollo' ? sum('rh') : null,
    sobre: so.length ? so.reduce((a, b) => a + b, 0) / so.length : null, sobreMax: so.length ? so.reduce((a, b) => Math.abs(b) > Math.abs(a) ? b : a, 0) : null,
    pct: (() => { if (!(std && std[0] > 0 && std[1] > 0 && act.length)) return null; const su = tipo === 'rollo' ? (largo > 0 ? std[0] * 1000 / std[1] / largo : 0) : std[0] * 1000 / std[1]; return su > 0 ? sum('uh') / su * 100 : null; })(), n };
}
// Semáforo: verde / amarillo / rojo para rendimiento y sobrepeso; 'g' si no hay dato.
export function semaforo(c, cfg = SEMAFORO0) {
  const k = { ...SEMAFORO0, ...(cfg || {}) };
  const r = c.pct === null || c.pct === undefined ? null : c.pct >= k.verde ? 'v' : c.pct >= k.amarillo ? 'a' : 'r';
  const a = c.sobre === null || c.sobre === undefined ? null : Math.abs(c.sobre) <= k.sobre ? 'v' : Math.abs(c.sobre) <= k.sobreRojo ? 'a' : 'r';
  const peor = [r, a].includes('r') ? 'r' : [r, a].includes('a') ? 'a' : (r || a) ? 'v' : null;
  return { r, s: a, all: peor };
}
export const fmt = (x, d = 1) => x === null || x === undefined || isNaN(x) ? '—' : Number(x).toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: d });
export const fsgn = (x, d = 1) => x === null || x === undefined || isNaN(x) ? '—' : (x > 0 ? '+' : '') + fmt(x, d);
