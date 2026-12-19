// Control de producción · Desviaciones, gráficos, exportación, impresión y Gestión (solo jefe).
import { ymd, dmy, addDays, pad, toNum, slug } from './rules.js';
import * as P from './prod.js';
import { X, st, clean, esc, hid, cfg, saveCfg, loadCfg, users, hashClave, motivosCp, esJefe, quien, hoyDoc, hData, asnsHorario, vigenteMaq, pillE, pillC, colVar, bgVar, totalesDe, totalesDia, horasDe, xlsxLibro, XLSX_T, descargarArchivo, suscribir } from './cpcore.js';

const fm = P.fnum;
const EST_FLT = [['todos', 'Todas'], ['crit', 'Críticas'], ['aten', 'Atención'], ['ok', 'Dentro'], ['otras', 'Condición / sin estándar']];
const ek = r => r.calc ? r.calc.est : 'incompleto';

/* ---------- carga ---------- */
export function desvEnter() { const d = st().dev; if (!d.rows && !d.busy) cargarDesv(); }
export async function cargarDesv() {
  const c = st(), d = c.dev; d.busy = true; X.paint();
  try {
    const hasta = c.fecha, desde = addDays(hasta, -(d.per - 1));
    const rows = await X.store().query('produccion', [['__id', '>=', `h_${desde}`], ['__id', '<=', `h_${hasta}_~`]]);
    d.rows = rows.filter(r => r.tipo === 'h'); d.key = desde + '|' + hasta; d.desde = desde; d.hasta = hasta;
  } catch (e) { console.error(e); X.toast('No se pudo cargar: ' + e.message); d.rows = []; }
  d.busy = false; X.paint();
}

/* ---------- gráficos (HTML/SVG, sin librerías) ---------- */
const barra = (l, pct, k, txt, max = 100) => `<div class="cpbar"><span class="cpl">${esc(l)}</span><span class="cpt"><span class="cpf" style="width:${Math.max(0, Math.min(100, pct === null ? 0 : pct / max * 100))}%;background:${colVar(k)}"></span></span><span class="cpv">${txt}</span></div>`;
function lineaSvg(pts, cf) {
  const W = 320, H = 130, L = 30, R = 8, T = 10, B = 22, n = pts.length; if (pts.filter(p => p.v !== null).length < 2) return '<div class="muted sm">Se necesitan al menos 2 días con datos para ver la tendencia.</div>';
  const vals = pts.map(p => p.v).filter(v => v !== null), max = Math.max(120, ...vals), y = v => T + (H - T - B) * (1 - Math.min(v, max) / max), x = i => L + (W - L - R) * (i / (n - 1));
  const path = []; pts.forEach((p, i) => { if (p.v !== null) path.push((path.length && pts[i - 1] && pts[i - 1].v !== null ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1)); });
  const lbl = [0, Math.floor((n - 1) / 2), n - 1].map(i => `<text x="${x(i).toFixed(1)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" font-size="9" fill="var(--muted)">${dmy(pts[i].f).slice(0, 5)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Tendencia diaria de Recibido %"><line x1="${L}" x2="${W - R}" y1="${y(cf.crit)}" y2="${y(cf.crit)}" stroke="var(--bad)" stroke-dasharray="3 3" stroke-width=".8"/><line x1="${L}" x2="${W - R}" y1="${y(cf.aten)}" y2="${y(cf.aten)}" stroke="var(--warn)" stroke-dasharray="3 3" stroke-width=".8"/><text x="2" y="${y(cf.crit) + 3}" font-size="9" fill="var(--bad)">${cf.crit}</text><text x="2" y="${y(cf.aten) + 3}" font-size="9" fill="var(--warn)">${cf.aten}</text><path d="${path.join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>${pts.map((p, i) => p.v === null ? '' : `<circle cx="${x(i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="2.6" fill="${colVar(P.colorEst(p.v, cf))}"/>`).join('')}${lbl}</svg>`;
}
function columnasSvg(items, cf) {
  const W = 320, H = 140, L = 8, B = 28, T = 16, n = items.length, bw = (W - L * 2) / n * .62, max = Math.max(100, ...items.map(i => i.v || 0));
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Recibido % promedio mensual">${items.map((it, i) => { const cx = L + (W - L * 2) * (i + .5) / n, h = it.v === null ? 0 : (H - T - B) * it.v / max; return `<rect x="${(cx - bw / 2).toFixed(1)}" y="${(H - B - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${colVar(P.colorEst(it.v, cf))}"/><text x="${cx.toFixed(1)}" y="${(H - B - h - 4).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--ink)">${it.v === null ? '—' : fm(it.v, 0) + '%'}</text><text x="${cx.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10" fill="var(--muted)">${it.l}</text>`; }).join('')}</svg>`;
}
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/* ---------- vista Desviaciones ---------- */
export function vDesv() {
  const c = st(), d = c.dev, cf = cfg();
  let h = `<div class="card"><div class="row sp"><h3>Análisis de heredada${X.TQ('cp-desv', 'Ayuda: desviaciones')}</h3></div><div class="seg" style="margin-top:8px" role="group" aria-label="Período">${[[7, '7 días'], [31, '31 días'], [180, '6 meses']].map(([n, l]) => `<button data-a="cp:per" data-v="${n}" aria-pressed="${d.per === n}">${l}</button>`).join('')}</div><div class="muted sm" style="margin-top:6px">Hasta el documento ${dmy(c.fecha)}.</div></div>`;
  if (d.busy || !d.rows) return h + '<div class="note">Cargando…</div>';
  const rows = d.rows, pr = P.promRecibido(rows), nd = e => rows.filter(r => ek(r) === e).length;
  const falU = rows.reduce((s, r) => s + (r.calc && P.cuentaEnPromedio(r.calc.est) ? r.calc.falta || 0 : 0), 0), falK = rows.reduce((s, r) => s + (r.calc && P.cuentaEnPromedio(r.calc.est) ? r.calc.faltaKg || 0 : 0), 0);
  h += `<div class="card"><div class="kpis" style="grid-template-columns:repeat(4,1fr)"><div class="kpi ${pr.pct === null ? '' : ({ ok: 'k-v', warn: 'k-a', bad: 'k-r' }[P.colorEst(pr.pct, cf)])}"><b>${P.fpct(pr.pct)}</b>Recibido planta</div><div class="kpi k-r"><b>${nd('crit')}</b>Críticas</div><div class="kpi k-a"><b>${nd('aten')}</b>Atención</div><div class="kpi k-v"><b>${nd('ok')}</b>Dentro</div></div>
  <div class="muted sm" style="margin-top:8px">${rows.length} heredada${rows.length === 1 ? '' : 's'} · ${pr.n} entran en el promedio · faltante ${fm(falU, 0)} u${falK ? ' (' + fm(falK, 0) + ' kg)' : ''}. Las que tienen condición operativa, sin estándar o sin ASN parcial no promedian.</div></div>`;
  if (!rows.length) return h + '<div class="note">Todavía no hay heredadas en este período.</div>';
  // % recibido por máquina + planta
  const pm = P.recibidoPorMaq(rows).sort((a, b) => P.LINEAS.indexOf(a.maq) - P.LINEAS.indexOf(b.maq));
  h += `<div class="card"><h3>% Recibido por máquina</h3><div class="muted sm" style="margin:2px 0 8px">Promedio ponderado del período (heredado ÷ estándar de la ventana).</div>${barra('Planta', pr.pct, P.colorEst(pr.pct, cf), P.fpct(pr.pct), 100)}<div style="border-top:1px solid var(--line);margin:6px 0"></div>${pm.map(x => barra(x.maq, x.pct, P.colorEst(x.pct, cf), P.fpct(x.pct) + ' <span class="muted">(' + x.n + ')</span>', 100)).join('') || '<div class="muted sm">Sin datos.</div>'}</div>`;
  // tendencia diaria
  const dias = P.diasAtras(d.hasta, Math.min(d.per, 31)), pts = dias.map(f => { const q = P.promRecibido(rows.filter(r => r.fecha === f)); return { f, v: q.pct }; });
  h += `<div class="card"><h3>Tendencia diaria (planta)</h3>${lineaSvg(pts, cf)}</div>`;
  // mensual
  if (d.per >= 180) {
    const ms = P.mesesAtras(d.hasta, 6).map(k => { const q = P.promRecibido(rows.filter(r => r.fecha.startsWith(k))); return { l: MES[+k.slice(5) - 1], v: q.pct }; });
    h += `<div class="card"><h3>Promedio mensual (6 meses)</h3>${columnasSvg(ms, cf)}</div>`;
  } else h += `<div class="card"><h3>Promedio mensual</h3><div class="muted sm">Elige «6 meses» arriba para ver el promedio de cada mes.</div></div>`;
  // ranking faltante en unidades
  const rk = pm.slice().sort((a, b) => b.falta - a.falta).filter(x => x.falta > 0).slice(0, 10), mx = rk.length ? rk[0].falta : 1;
  h += `<div class="card"><h3>Máquinas con más faltante (unidades)</h3><div class="muted sm" style="margin:2px 0 8px">Unidades que debieron llegar en la ventana y no llegaron.</div>${rk.map(x => `<div class="cpbar"><span class="cpl">${x.maq}</span><span class="cpt"><span class="cpf" style="width:${x.falta / mx * 100}%;background:var(--bad)"></span></span><span class="cpv">${fm(x.falta, 0)} u${x.faltaKg ? ' · ' + fm(x.faltaKg, 0) + ' kg' : ''}</span></div>`).join('') || '<div class="muted sm">Sin faltantes.</div>'}</div>`;
  // cobertura
  h += `<div class="card"><h3>Cobertura por línea</h3><div class="muted sm" style="margin:2px 0 6px">Completo = la línea ya estaba vigente todo el período. Parcial = entró a medio período.</div><div class="row wrap">${P.LINEAS.map(m => { const v = (c.cfg && c.cfg.lineas || {})[m], full = !v || v <= d.desde, n = rows.filter(r => r.maq === m).length; return X.pill(full ? 'ok' : 'warn', `${m} · ${full ? 'Completo' : 'Parcial desde ' + dmy(v).slice(0, 5)} · ${n}`); }).join('')}</div></div>`;
  // historial
  const flt = c.flt, lista = rows.filter(r => flt === 'todos' ? true : flt === 'otras' ? ['cond', 'sinstd', 'sinparcial', 'incompleto', 'neg'].includes(ek(r)) : ek(r) === flt).sort((a, b) => (b.fecha + b.h).localeCompare(a.fecha + a.h) || P.LINEAS.indexOf(a.maq) - P.LINEAS.indexOf(b.maq));
  const lim = d.lim || 40;
  h += `<div class="card"><h3>Historial</h3><div class="tabs" style="margin:6px 0">${EST_FLT.map(([k, l]) => `<button class="chip" data-a="cp:flt" data-v="${k}" aria-pressed="${flt === k}">${l}</button>`).join('')}</div><div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Fecha</th><th>H</th><th>Máq.</th><th>Cód.</th><th class="n">Her.</th><th class="n">Est.</th><th class="n">%</th><th>Estado</th></tr></thead><tbody>${lista.slice(0, lim).map(r => `<tr ${esJefe() ? `data-a="cp:he" data-id="${esc(r.id)}" style="cursor:pointer"` : ''}><td>${dmy(r.fecha).slice(0, 5)}</td><td>${r.h}</td><td><b>${r.maq}</b></td><td>${esc(r.cod || '')}</td><td class="n">${r.calc && r.calc.her !== null ? fm(r.calc.her, 0) : '—'}</td><td class="n">${r.calc && r.calc.sv ? fm(r.calc.sv, 0) : '—'}</td><td class="n">${r.calc && r.calc.pct !== null ? P.fpct(r.calc.pct) : '—'}</td><td>${r.cond ? esc(r.cond) : pillE(ek(r))}</td></tr>`).join('')}</tbody></table></div>${lista.length > lim ? `<button class="btn ghost full" style="margin-top:6px" data-a="cp:mas">Ver más (${lista.length - lim})</button>` : ''}${esJefe() ? '<div class="muted sm" style="margin-top:6px">Toca una fila para corregirla.</div>' : ''}</div>`;
  h += `<div class="row" style="gap:8px"><button class="btn sec" style="flex:1" data-a="cp:xl">${X.ic('dl')} Excel</button><button class="btn sec" style="flex:1" data-a="cp:pdf">PDF / imprimir</button></div>`;
  return h;
}

/* ---------- exportar ---------- */
export async function exportarExcel() {
  const c = st(), f = c.fecha, H = c.data.h.slice().sort((a, b) => (a.h + a.maq).localeCompare(b.h + b.maq)), A = c.data.a.slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const her = [['Fecha', 'Horario', 'Máquina', 'Código', 'Descripción', 'Condición', 'ASN parcial (sistema)', 'N° ASN parcial', 'Contado en rack', 'Heredado', 'Estándar ventana', 'Recibido %', 'Faltante u', 'Faltante kg', 'Estado', 'Observaciones', 'Registrador']];
  H.forEach(r => her.push([dmy(r.fecha), r.h, r.maq, r.cod, r.nombre, r.cond, r.parcial, r.asnP, r.contado, r.calc && r.calc.her, r.calc && r.calc.sv, r.calc && r.calc.pct, r.calc && r.calc.falta, r.calc && r.calc.faltaKg, (P.ESTADO[ek(r)] || {}).t, r.obs, r.por]));
  const dia = [['Fecha', 'Horario', 'Turno', 'Máquina', 'Tipo de ASN', 'N° ASN', 'Código', 'Descripción', 'Presentación', 'Cantidad', 'Metros', 'Observaciones', 'Registrador', 'Anulado']];
  A.forEach(r => dia.push([dmy(r.fecha), r.h, r.t, r.maq, P.tipoTxt(r.tp), r.asn, r.cod, r.nombre, P.fmtTxt(r.fmt, 1), r.u, r.m, r.obs, r.por, r.anulado ? 'Sí' : '']));
  const tot = [['Fecha', 'Horario', 'Máquina', 'ASN', 'Unidades', 'Metros', 'Estándar del turno (u)', 'Estándar del turno (m)', 'Cumplimiento %', 'Heredada (control)', 'Estado']];
  ['N', 'M', 'T'].forEach(h => { if (!asnsHorario(h).length && !c.data.h.some(x => x.h === h)) return; const d = totalesDe(h); d.rows.forEach(r => tot.push([dmy(f), h, r.maq, r.t.racks, r.t.u, r.t.m, r.t.std, r.t.stdM, r.t.pct, r.t.her, (P.estCump[r.t.est] || {}).t])); tot.push([dmy(f), h, 'PLANTA', d.planta.racks, d.planta.u, d.planta.m, d.planta.std, d.planta.stdM, d.planta.pct, '', (P.estCump[d.planta.est] || {}).t]); });
  const dev = [['Fecha', 'Horario', 'Máquina', 'Código', 'Condición', 'ASN parcial', 'Contado', 'Heredado', 'Estándar ventana', 'Recibido %', 'Faltante u', 'Estado']];
  (c.dev.rows || []).slice().sort((a, b) => (a.fecha + a.h).localeCompare(b.fecha + b.h)).forEach(r => dev.push([dmy(r.fecha), r.h, r.maq, r.cod, r.cond, r.parcial, r.contado, r.calc && r.calc.her, r.calc && r.calc.sv, r.calc && r.calc.pct, r.calc && r.calc.falta, (P.ESTADO[ek(r)] || {}).t]));
  const bytes = await xlsxLibro([{ nombre: 'Producción heredada', filas: her, anchos: [11, 8, 9, 9, 38, 22, 12, 12, 12, 10, 12, 10, 10, 10, 18, 30, 20], dec: [11, 13] }, { nombre: 'Control diario', filas: dia, anchos: [11, 8, 7, 9, 30, 12, 9, 38, 20, 10, 10, 30, 20, 8] },
  { nombre: 'Totales', filas: tot, anchos: [11, 8, 10, 8, 10, 10, 14, 14, 12, 12, 18], dec: [8] }, { nombre: 'Desviaciones', filas: dev, anchos: [11, 8, 9, 9, 22, 12, 10, 10, 12, 10, 10, 18], dec: [9] }]);
  descargarArchivo(bytes, `control_produccion_${f}.xlsx`, XLSX_T); X.toast('Excel descargado');
}
export function imprimir() { document.body.classList.add('imprimiendo-cp'); setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('imprimiendo-cp'), 500); }, 50); }

/* ---------- acciones de Desviaciones ---------- */
export async function desvClick(a, b) {
  const c = st(), v = b.dataset.v;
  if (a === 'cp:per') { c.dev.per = +v; c.dev.rows = null; c.dev.lim = 40; return cargarDesv(); }
  if (a === 'cp:flt') { c.flt = v; c.dev.lim = 40; return X.paint(); }
  if (a === 'cp:mas') { c.dev.lim = (c.dev.lim || 40) + 40; return X.paint(); }
  if (a === 'cp:he') { const r = (c.dev.rows || []).find(x => x.id === b.dataset.id); if (!r) return; c.fecha = r.fecha; c.h = r.h; c.tab = 'hered'; c.open = null; c.f = null; c.cargado = false; c.loaded = ''; suscribir(); X.paint(); return; }
  return gestClick(a, b);
}
export function desvInput(t, ch) { return gestInput(t, ch); }

/* =====================  GESTIÓN (solo jefe)  ===================== */
const gst = () => { const c = st(); return c.g || (c.g = { fecha: hoyDoc().fecha, rows: null, busy: false, msg: '', pq: '', edit: null }); };
export async function gestEnter(tab) {
  const c = st(); if (tab === 'pcfg' || tab === 'pkeys' || tab === 'pmot') await loadCfg();
  if (tab === 'pcorr') cargarCorr();
}
async function cargarCorr() {
  const g = gst(); g.busy = true; X.paint();
  try { g.rows = await X.store().query('produccion', [['fecha', '==', g.fecha]]); } catch (e) { g.rows = []; X.toast('No se pudo cargar'); }
  g.busy = false; X.paint();
}
const cardCfg = () => {
  const c = cfg(), cf = st().cfg || {}, L = (cf.lineas || {});
  return `<div class="card"><h3>Configuración del Control de producción${X.TQ('cp-cfg', 'Ayuda: configuración')}</h3><div class="muted sm" style="margin:2px 0 6px">Lo que cambies rige desde ahora; los registros ya guardados no se recalculan.</div>
  <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px">${[['gv', 'Ventana de heredada (min)', c.ventana], ['gav', 'Aviso de cierre (min antes)', c.aviso], ['gcr', 'Recibido crítico bajo (%)', c.crit], ['gat', 'Recibido atención bajo (%)', c.aten], ['gtr', 'Rack distinto al estándar (%)', c.tolRack]].map(([i, l, v]) => `<div><label class="f2" style="margin-top:0" for="${i}">${l}</label><input class="in" id="${i}" inputmode="decimal" value="${v}"></div>`).join('')}</div>
  <h3 style="margin-top:12px">Horas por jornada</h3><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${[['T', 'Tarde'], ['M', 'Mañana'], ['N', 'Noche'], ['S', 'Mañana sábado'], ['E', 'Especial']].map(([k, l]) => `<div><label class="f2" style="margin-top:0" for="gh_${k}">${l}</label><input class="in" id="gh_${k}" inputmode="decimal" value="${c.horas[k]}"></div>`).join('')}</div>
  <div class="muted sm" style="margin-top:8px">El cumplimiento usa el semáforo del Reporte de rendimiento (verde ≥ ${c.verde}%, amarillo ≥ ${c.amarillo}%).</div>
  <h3 style="margin-top:12px">Líneas vigentes (desde)</h3><div class="muted sm" style="margin-bottom:6px">Una línea no cuenta antes de su fecha. Vacío = siempre vigente.</div><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px">${P.LINEAS.map(m => `<div><label class="f2" style="margin-top:0" for="gl_${m}">${m}</label><input class="in" id="gl_${m}" type="date" value="${L[m] || ''}"></div>`).join('')}</div>
  <button class="btn full" style="margin-top:12px" data-a="cp:gcfg">Guardar configuración</button></div>`;
};
const cardKeys = () => `<div class="card"><h3>Claves de registradores${X.TQ('cp-keys', 'Ayuda: claves')}</h3><div class="muted sm" style="margin:2px 0 6px">Cada registrador usa una clave personal de 4 dígitos. Tú la creas o la reseteas aquí. La clave dura todo el turno.</div>${users().map(u => `<div style="padding:8px 0;border-top:1px solid var(--line)"><div class="row sp"><span><b>${esc(u.name)}</b><br><span class="muted sm">${esc(P.ROLES[u.rol] || '')}</span></span>${u.hash ? X.pill('ok', 'Con clave') : X.pill('warn', 'Sin clave')}</div><div class="row" style="gap:8px;margin-top:6px"><input class="in" id="gk_${esc(u.id)}" type="password" inputmode="numeric" maxlength="4" placeholder="4 dígitos" autocomplete="off" style="flex:1"><button class="btn sec sm" data-a="cp:gk" data-id="${esc(u.id)}">${u.hash ? 'Cambiar' : 'Crear'}</button></div></div>`).join('')}
  <div style="padding-top:10px;border-top:1px solid var(--line)"><h3>Agregar registrador</h3><label class="f2" for="gkn">Nombre</label><input class="in" id="gkn" autocomplete="off"><label class="f2" for="gkr">Cargo</label><select class="in" id="gkr">${Object.entries(P.ROLES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><button class="btn full" style="margin-top:8px" data-a="cp:gka">Agregar</button></div></div>`;
function cardCorr() {
  const g = gst(); let h = `<div class="card"><h3>Correcciones y anulaciones</h3><label class="f2" for="gcf">Documento (fecha)</label><input class="in" id="gcf" type="date" data-cp="gcf" value="${g.fecha}" max="${hoyDoc().fecha}"></div>`;
  if (g.busy || !g.rows) return h + '<div class="note">Cargando…</div>';
  const A = g.rows.filter(r => r.tipo === 'a').sort((a, b) => String(a.at).localeCompare(String(b.at))), Hh = g.rows.filter(r => r.tipo === 'h').sort((a, b) => (a.h + a.maq).localeCompare(b.h + b.maq));
  h += `<div class="card"><h3>ASN (${A.length})</h3>${A.length ? A.map(a => `<div class="row sp" style="padding:6px 0;border-top:1px solid var(--line);${a.anulado ? 'opacity:.55' : ''}"><span class="sm"><b>${esc(a.maq)}</b> · ${esc(P.tipoTxt(a.tp, 1))} · ASN ${esc(a.asn)} · ${esc(a.cod)} · <b>${fm(toNum(a.u), 0)}</b> u<br><span class="muted">${a.h} · ${esc(a.por || '')}${a.anulado ? ' · ANULADO' : ''}</span></span><span class="row" style="gap:4px"><button class="btn ghost sm" data-a="cp:gan" data-id="${esc(a.id)}" data-v="${a.anulado ? 0 : 1}">${a.anulado ? 'Restaurar' : 'Anular'}</button><button class="btn ghost sm" data-a="cp:gdel" data-id="${esc(a.id)}">Borrar</button></span></div>`).join('') : '<div class="muted sm">Sin ASN este día.</div>'}</div>`;
  h += `<div class="card"><h3>Heredadas (${Hh.length})</h3>${Hh.length ? Hh.map(r => `<div class="row sp" style="padding:6px 0;border-top:1px solid var(--line)"><span class="sm"><b>${esc(r.maq)}</b> · ${r.h} · ${esc(r.cod || '')} · ${r.calc && r.calc.her !== null ? fm(r.calc.her, 0) + ' u' : '—'}<br><span class="muted">${(P.ESTADO[ek(r)] || {}).t || ''} · ${esc(r.por || '')}</span></span><button class="btn ghost sm" data-a="cp:gdel" data-id="${esc(r.id)}">Borrar</button></div>`).join('') : '<div class="muted sm">Sin heredadas este día.</div>'}</div>`;
  return h;
}
const cardRes = () => `<div class="card"><h3>Respaldo del Control de producción</h3><div class="muted sm" style="margin:2px 0 8px">Descarga todas las heredadas, ASN y la configuración de esta herramienta (sin las claves). Solo el jefe puede descargarlo.</div><button class="btn full" data-a="cp:gres">${X.ic('dl')} Descargar respaldo</button><div id="rsmsg" class="sm" style="margin-top:8px"></div></div>`;
export function gestHtml(tab) {
  if (tab === 'pcfg') return cardCfg(); if (tab === 'pkeys') return cardKeys(); if (tab === 'pcorr') return cardCorr(); if (tab === 'pres') return cardRes();
  if (tab === 'mot') return cardMot(); if (tab === 'pmot') return cardPmot(); if (tab === 'prodcat') return cardProd();
  return '';
}

/* ----- motivos (lista única editable) ----- */
function cardMot() {
  const l = X.motivos();
  return `<div class="card"><h3>Motivos y condiciones${X.TQ('g-mot', 'Ayuda: motivos')}</h3><div class="muted sm" style="margin:2px 0 8px">Lista común de Fichas de Parámetros y Reporte de rendimiento. El Control de producción tiene sus propios motivos (Gestión de Control de producción → Motivos). Los registros ya guardados conservan el texto original.</div>
  ${l.map((m, i) => `<div class="row sp" style="padding:6px 0;border-top:1px solid var(--line)"><span class="sm">${esc(m)}</span><span class="row" style="gap:4px"><button class="btn ghost sm" data-a="cp:mup" data-i="${i}" aria-label="Subir" ${i ? '' : 'disabled'}>↑</button><button class="btn ghost sm" data-a="cp:mren" data-i="${i}">Renombrar</button><button class="btn ghost sm" data-a="cp:mdel" data-i="${i}">Quitar</button></span></div>`).join('')}
  <label class="f2" for="gmn">Agregar motivo o condición</label><div class="row" style="gap:8px"><input class="in" id="gmn" autocomplete="off" style="flex:1"><button class="btn sm" data-a="cp:madd">Agregar</button></div>
  <button class="btn ghost full" style="margin-top:10px" data-a="cp:mrst">Volver a la lista original</button></div>`;
}

/* ----- motivos propios del Control de producción ----- */
function cardPmot() {
  const l = motivosCp();
  return `<div class="card"><h3>Motivos del Control de producción${X.TQ('cp-mot', 'Ayuda: motivos del control')}</h3><div class="muted sm" style="margin:2px 0 8px">Lista propia de esta herramienta, separada de Fichas y Reporte de rendimiento. «${esc(P.NORMAL)}» siempre aparece primero y no se edita. Los registros ya guardados conservan el texto original.</div>
  <div class="row sp" style="padding:6px 0;border-top:1px solid var(--line)"><span class="sm"><b>${esc(P.NORMAL)}</b> <span class="muted">(fijo)</span></span></div>
  ${l.map((m, i) => `<div class="row sp" style="padding:6px 0;border-top:1px solid var(--line)"><span class="sm">${esc(m)}</span><span class="row" style="gap:4px"><button class="btn ghost sm" data-a="cp:pmup" data-i="${i}" aria-label="Subir" ${i ? '' : 'disabled'}>↑</button><button class="btn ghost sm" data-a="cp:pmren" data-i="${i}">Renombrar</button><button class="btn ghost sm" data-a="cp:pmdel" data-i="${i}">Quitar</button></span></div>`).join('')}
  <label class="f2" for="gpmn">Agregar motivo</label><div class="row" style="gap:8px"><input class="in" id="gpmn" autocomplete="off" style="flex:1"><button class="btn sm" data-a="cp:pmadd">Agregar</button></div>
  <button class="btn ghost full" style="margin-top:10px" data-a="cp:pmrst">Volver a la lista original</button></div>`;
}

/* ----- catálogo único de productos ----- */
function cardProd() {
  const g = gst(), F = X.fichaTodo(), cods = Object.keys(F), n = k => cods.filter(c => F[c][k] > 0).length;
  const q = g.pq.trim().toLowerCase(), res = q.length >= 2 ? cods.filter(c => c.includes(q) || (X.nomDe(c) || F[c].n || '').toLowerCase().includes(q)).slice(0, 8) : [];
  let h = `<div class="card"><h3>Catálogo de productos${X.TQ('g-prod', 'Ayuda: catálogo de productos')}</h3><div class="muted sm" style="margin:2px 0 8px">Fuente única de pesos y estándares para todas las herramientas. Viene de la ficha de extrusión y de la base de estándares; aquí puedes corregir un producto.</div>
  <div class="row wrap">${X.pill('ok', cods.length + ' productos')}${X.pill('mut', n('pv') + ' con peso estándar')}${X.pill(n('pr') < cods.length ? 'warn' : 'ok', n('pr') + ' con peso reciclado')}${X.pill('mut', n('ur') + ' con rack estándar')}${X.pill('mut', cods.filter(c => (F[c].m || []).length).length + ' con máquinas')}</div>
  <label class="f2" for="gpq">Buscar por código o nombre</label><input class="in" id="gpq" data-cp="gpq" autocomplete="off" value="${esc(g.pq)}">`;
  h += res.map(c => { const f = F[c]; return `<div style="padding:8px 0;border-top:1px solid var(--line)"><div class="row sp"><span class="sm"><b>${c}</b> · ${esc(X.nomDe(c) || f.n || '')}</span><button class="btn ghost sm" data-a="cp:pe" data-c="${c}">Editar</button></div><div class="muted sm">Peso ${f.pv ? fm(f.pv, 1) + ' g' : '—'} · reciclado ${f.pr ? fm(f.pr, 1) + ' g' : '—'} · rack ${f.ur ? fm(f.ur, 0) : '—'} · paquete ${f.up ? fm(f.up, 0) : '—'} · máq. ${(f.m || []).join(', ') || '—'}${f.edit ? ' · <b>editado</b>' : ''}</div></div>`; }).join('');
  if (g.edit) { const f = F[g.edit]; h += `<div class="card" style="margin-top:8px;background:var(--navy-tint)"><b>Editar ${g.edit}</b><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px">${[['pv', 'Peso estándar (g)'], ['pr', 'Peso reciclado 100% (g)'], ['ur', 'Unidades por rack'], ['up', 'Unidades por paquete']].map(([k, l]) => `<div><label class="f2" for="pe_${k}">${l}</label><input class="in" id="pe_${k}" inputmode="decimal" value="${f[k] || ''}"></div>`).join('')}</div><label class="f2" for="pe_m">Máquinas posibles (separadas por coma)</label><input class="in" id="pe_m" value="${esc((f.m || []).join(', '))}" placeholder="E70, E80"><div class="row" style="margin-top:10px"><button class="btn" data-a="cp:pes">Guardar</button><button class="btn ghost" data-a="cp:pex">Cancelar</button></div></div>`; }
  return h + '</div>';
}

/* ---------- acciones de Gestión ---------- */
export function gestInput(t, ch) {
  const g = gst(), k = t.dataset.cp;
  if (k === 'gpq') { g.pq = t.value; const pos = t.selectionStart; X.paint(); const e = document.getElementById('gpq'); if (e) { e.focus(); try { e.setSelectionRange(pos, pos); } catch (x) { } } return; }
  if (k === 'gcf' && ch) { if (!t.value || t.value > hoyDoc().fecha) return; g.fecha = t.value; g.rows = null; return cargarCorr(); }
}
const num = id => toNum((document.getElementById(id) || {}).value);
export async function gestClick(a, b) {
  const c = st(), g = gst(); if (!a.startsWith('cp:g') && !a.startsWith('cp:m') && !a.startsWith('cp:p')) return;
  if (!X.S.jefe && !(c.ses && c.ses.rol === 'jefe')) return X.toast('Solo el jefe');
  if (a === 'cp:gcfg') {
    const o = { ventana: num('gv'), aviso: num('gav'), crit: num('gcr'), aten: num('gat'), tolRack: num('gtr') };
    if (!(o.ventana >= 5 && o.ventana <= 60)) return X.toast('La ventana debe estar entre 5 y 60 minutos');
    if (!(o.aviso >= 0 && o.aviso <= 30)) return X.toast('El aviso de cierre va de 0 a 30 minutos');
    if (!(o.crit > 0 && o.aten > o.crit && o.aten <= 100)) return X.toast('Revisa los umbrales: crítico < atención ≤ 100');
    if (!(o.tolRack > 0)) return X.toast('Revisa la tolerancia de rack');
    const horas = {}; for (const k of ['T', 'M', 'N', 'S', 'E']) { const v = num('gh_' + k); if (!(v > 0 && v <= 24)) return X.toast('Revisa las horas de la jornada'); horas[k] = v; }
    const lineas = {}; P.LINEAS.forEach(m => { const v = (document.getElementById('gl_' + m) || {}).value; if (v) lineas[m] = v; });
    await saveCfg({ ...o, horas, lineas }); X.toast('Configuración guardada'); return X.paint();
  }
  if (a === 'cp:gk') {
    const id = b.dataset.id, pin = ((document.getElementById('gk_' + id) || {}).value || '').trim(); if (!/^\d{4}$/.test(pin)) return X.toast('La clave son 4 dígitos');
    const hs = await hashClave(id, pin);
    await saveCfg({ users: users().map(u => ({ id: u.id, name: u.name, rol: u.rol, hash: u.id === id ? hs : u.hash || null })) }); X.toast('Clave guardada'); return X.paint();
  }
  if (a === 'cp:gka') {
    const n = ((document.getElementById('gkn') || {}).value || '').trim().replace(/\s+/g, ' '), r = (document.getElementById('gkr') || {}).value || 'ayu'; if (n.length < 3) return X.toast('Escribe el nombre');
    const id = slug(n); if (users().some(u => u.id === id)) return X.toast('Ya existe ese registrador');
    await saveCfg({ users: [...users().map(u => ({ id: u.id, name: u.name, rol: u.rol, hash: u.hash || null })), { id, name: n, rol: r, hash: null }] }); X.toast('Agregado: crea su clave'); return X.paint();
  }
  if (a === 'cp:gan') { const an = b.dataset.v === '1', q = quien(); await X.guardar(X.store().update('produccion', b.dataset.id, clean({ anulado: an, anPor: an ? q.name : '', anAt: an ? X.iso() : '' }))); return cargarCorr(); }
  if (a === 'cp:gdel') { if (!confirm('¿Borrar definitivamente este registro?')) return; await X.guardar(X.store().del('produccion', b.dataset.id)); return cargarCorr(); }
  if (a === 'cp:gres') return X.respaldoTool('prod');
  if (a.startsWith('cp:pm')) {
    await loadCfg(); const l = motivosCp().slice(), i = +b.dataset.i, sv = async nl => { await saveCfg({ motivos: nl }); return X.paint(); };
    if (a === 'cp:pmadd') { const v = ((document.getElementById('gpmn') || {}).value || '').trim(); if (v.length < 3) return X.toast('Escribe el motivo'); if ([...l, P.NORMAL].some(x => x.toLowerCase() === v.toLowerCase())) return X.toast('Ya existe'); X.toast('Motivo agregado'); return sv([...l, v]); }
    if (a === 'cp:pmdel') { if (!confirm('¿Quitar «' + l[i] + '» de la lista? Los registros ya guardados no cambian.')) return; l.splice(i, 1); return sv(l); }
    if (a === 'cp:pmren') { const n = (prompt('Nuevo nombre', l[i]) || '').trim(); if (!n || n === l[i]) return; l[i] = n; return sv(l); }
    if (a === 'cp:pmup') { if (i < 1) return; [l[i - 1], l[i]] = [l[i], l[i - 1]]; return sv(l); }
    if (a === 'cp:pmrst') { if (!confirm('¿Volver a la lista original (Fuera de programa, Falta de personal, Cambio de producto, Cambio de rack, Línea detenida)?')) return; return sv(P.MOTIVOS_CP.slice()); }
  }
  if (a === 'cp:madd') { const v = ((document.getElementById('gmn') || {}).value || '').trim(); if (v.length < 3) return X.toast('Escribe el motivo'); const l = X.motivos(); if (l.some(x => x.toLowerCase() === v.toLowerCase())) return X.toast('Ya existe'); await X.saveMotivos([...l, v]); X.toast('Motivo agregado'); return X.paint(); }
  if (a === 'cp:mdel') { const l = X.motivos().slice(), i = +b.dataset.i; if (!confirm('¿Quitar «' + l[i] + '» de la lista? Los registros ya guardados no cambian.')) return; l.splice(i, 1); await X.saveMotivos(l); return X.paint(); }
  if (a === 'cp:mren') { const l = X.motivos().slice(), i = +b.dataset.i, n = (prompt('Nuevo nombre', l[i]) || '').trim(); if (!n || n === l[i]) return; l[i] = n; await X.saveMotivos(l); return X.paint(); }
  if (a === 'cp:mup') { const l = X.motivos().slice(), i = +b.dataset.i; if (i < 1) return; [l[i - 1], l[i]] = [l[i], l[i - 1]]; await X.saveMotivos(l); return X.paint(); }
  if (a === 'cp:mrst') { if (!confirm('¿Volver a la lista original (los 7 motivos de Fichas)?')) return; await X.saveMotivos(P.MOTIVOS_DEF.slice()); return X.paint(); }
  if (a === 'cp:pe') { g.edit = b.dataset.c; return X.paint(); }
  if (a === 'cp:pex') { g.edit = null; return X.paint(); }
  if (a === 'cp:pes') {
    const cod = g.edit, o = {}; for (const k of ['pv', 'pr', 'ur', 'up']) { const v = num('pe_' + k); if (!isNaN(v) && v > 0) o[k] = v; else if (!isNaN(v) && v < 0) return X.toast('Valores no válidos'); }
    const ms = ((document.getElementById('pe_m') || {}).value || '').split(/[,;\s]+/).map(x => x.trim().toUpperCase().replace(/^E50$/, 'E51')).filter(Boolean); if (ms.some(m => !P.LINEAS.includes(m))) return X.toast('Máquina no válida (usa E30, E40, E51…)'); o.m = ms;
    await X.saveFichaOver(cod, o); g.edit = null; X.toast('Producto actualizado'); return X.paint();
  }
}
