// Control de producción · pantallas: Mi turno, Llegada (heredada), Registrar (ASN) y Totales. Análisis y Gestión están en cpdesv.js.
import { ymd, dmy, addDays, pad, toNum, HORARIOS, NAVES, MAQS } from './rules.js';
import * as P from './prod.js';
import { X, st, clean, esc, hid, mid, cfg, users, hashClave, motivosCp, loadCpSes, saveCpSes, expira, quien, puedeRegistrar, esJefe, hoyDoc, cpEnter, suscribir, flushPend, hData, asnsMaq, asnsHorario, metaDe, rendCod, rendDet, fichaDet, lastCod, vigenteMaq, pillE, pillC, colVar, bgVar, hLabel, fechaOk, totalesDe, totalesDia, horasDe, jornadaMeta, saveCfg } from './cpcore.js';
import { vDesv, desvClick, desvInput, desvEnter, exportarExcel, imprimir } from './cpdesv.js';

const TABS = [['turno', 'Mi turno', 'home'], ['hered', 'Llegada', 'inbox'], ['diario', 'Registrar', 'plus'], ['tot', 'Totales', 'chart'], ['desv', 'Análisis', 'gauge']];
const SEC = { turno: '#2A2670', hered: '#2a78d6', diario: '#1baf7a', tot: '#eb6834', desv: '#7b61c9' };
const fm = P.fnum, num = v => { const x = toNum(v); return isNaN(x) ? 0 : x; };
const colorK = k => k === 'ok' ? 'k-v' : k === 'warn' ? 'k-a' : k === 'bad' ? 'k-r' : '';
const editable = () => puedeRegistrar() && (esJefe() || st().fecha === hoyDoc().fecha);
const alHtml = (al, tit) => al && al.length ? `<div class="winl cq-av"><b>${tit || 'Avisos (no impiden guardar)'}:</b><ul>${al.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
const maqsVig = () => MAQS.filter(m => vigenteMaq(m));

/* ---------- piezas comunes ---------- */
function sesBar() {
  const s = st().ses;
  if (!s) return X.S.jefe ? `<div class="cq-ses"><span class="cq-av2">${X.ic('user')}</span><span class="sm"><b>${esc(X.S.jefe.name)}</b><br><span class="muted">Jefe de planta</span></span></div>` : '';
  const v = new Date(s.until - 60 * 60000);
  return `<div class="cq-ses"><span class="cq-av2">${X.ic('user')}</span><span class="sm" style="flex:1"><b>${esc(s.name)}</b><br><span class="muted">${esc(P.ROLES[s.rol] || '')}${s.t ? ' · Turno ' + esc(s.t) : ''} · clave hasta ${pad(v.getHours())}:${pad(v.getMinutes())}</span></span><button class="btn sec sm" data-a="cp:out">Salir</button></div>`;
}
function loginCard() {
  const c = st(), us = users(), t = c.lt || (X.S.ses && X.S.ses.t) || '';
  return `<div class="card cq-login"><div class="row sp"><h3>Identifícate para registrar</h3>${X.TQ('cp-clave', 'Ayuda: clave de registrador')}</div><div class="muted sm" style="margin:2px 0 6px">Solo los registradores autorizados ingresan datos. La clave dura todo tu turno. Ver Totales y Análisis no requiere clave.</div>
  <label class="f2" for="cpu">Registrador</label><select class="in" id="cpu" data-cp="lu"><option value="">Elegir…</option>${us.map(u => `<option value="${esc(u.id)}" ${c.lu === u.id ? 'selected' : ''} ${u.hash ? '' : 'disabled'}>${esc(u.name)} · ${esc(P.ROLES[u.rol] || '')}${u.hash ? '' : ' (sin clave: la crea el jefe)'}</option>`).join('')}</select>
  <label class="f2" for="cpp">Clave de 4 dígitos</label><input class="in" id="cpp" type="password" inputmode="numeric" maxlength="4" autocomplete="off">
  <label class="f2">Turno</label><div class="seg" role="group" aria-label="Turno">${['1', '2', '3'].map(x => `<button data-a="cp:lt" data-v="${x}" aria-pressed="${t === x}">Turno ${x}</button>`).join('')}</div>
  ${c.err ? `<div class="err" style="margin-top:8px">${esc(c.err)}</div>` : ''}<button class="btn full" style="margin-top:10px" data-a="cp:login">Entrar</button></div>`;
}
// Fecha y horario: una sola línea que se abre al tocarla.
function ctxBar() {
  const c = st(), hd = hoyDoc(), jf = esJefe(), otro = c.fecha !== hd.fecha || c.h !== hd.h;
  return `<div class="cq-ctx"><button class="cq-chip" data-a="cp:ctx" aria-expanded="${!!c.ctx}">${X.ic('clock')}<span>${dmy(c.fecha)} · ${hLabel(c.h)}</span><span class="muted">${otro ? 'otro turno' : 'turno actual'}</span></button>${otro ? '<button class="cq-chip cq-back" data-a="cp:ahora">Volver al actual</button>' : ''}</div>
  ${c.ctx ? `<div class="card cq-ctxp"><label class="f2" style="margin-top:0" for="cpf">Documento (fecha)</label><input class="in" id="cpf" type="date" data-cp="fecha" value="${c.fecha}" max="${hd.fecha}" ${jf ? '' : 'disabled'}>${jf ? '' : '<div class="muted sm" style="margin-top:4px">Solo el jefe cambia de día.</div>'}
  <label class="f2">Horario</label><div class="seg" role="group" aria-label="Horario">${['N', 'M', 'T'].map(x => `<button data-a="cp:h" data-v="${x}" aria-pressed="${c.h === x}">${HORARIOS[x]}</button>`).join('')}</div>${otro && !jf ? '<div class="winl" style="margin-top:8px">Estás viendo otro día u horario. Solo el jefe puede registrar días anteriores.</div>' : ''}</div>` : ''}`;
}
// Descripción COMPLETA del producto (sin recortar) + estándar.
function codInfo(m, cod) {
  if (!cod) return ''; const nm = X.nomDe(cod), uh = X.uhOf(m, cod), fi = X.fichaOf(cod), lg = X.largoDe(m, cod), tp = X.tipoDe(m, cod);
  const al = P.alertaMaqCod(cod, m, fi, X.stdTiene(m, cod));
  return `<div class="cq-prod">${nm ? `<b>${esc(nm)}</b>` : '<span style="color:var(--warn)">Código no encontrado en el catálogo.</span>'}${nm ? `<div class="muted sm">${tp === 'rollo' ? 'Rollo' : tp === 'tira' ? 'Tira' : 'Tubo'}${lg > 0 ? ' · ' + fm(lg, 0) + ' m' : ''} · ${uh > 0 ? 'estándar ' + fm(uh, 0) + (tp === 'rollo' ? ' rollos/h' : ' u/h') : 'sin estándar en ' + m}</div>` : ''}</div>${al ? `<div class="winl" style="margin-top:6px">${esc(al)}</div>` : ''}`;
}
const optMot = sel => `<option value="">${esc(P.NORMAL)}</option>${motivosCp().map(x => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('')}${sel && !motivosCp().includes(sel) ? `<option selected>${esc(sel)}</option>` : ''}`;
const defFmt = (m, cod, prev) => { const fs = P.formatosDe(m); if (fs.length === 1) return fs[0]; if (prev && fs.includes(prev)) return prev; return X.tipoDe(m, cod) === 'rollo' ? 'rollo' : 'rack'; };
const palabra = f => P.esRollo(f) ? 'rollos' : 'tubos';
// Largo efectivo en metros: el del nombre/estándar, o el escrito a mano.
const lgEf = (m, cod, lg) => X.largoAuto(m, cod) ? X.largoDe(m, cod) : (num(lg) > 0 ? num(lg) : X.largoDe(m, cod));
function largoHtml(m, cod, fmt, lg, t) {
  if (!cod || X.largoAuto(m, cod)) return '';
  const rq = P.esRollo(fmt);
  return `<label class="f2" for="cq_lg_${t}">Largo ${rq ? 'del rollo' : 'del tubo'} (m)${rq ? '' : ' · opcional'}</label><input class="in" id="cq_lg_${t}" data-cp="${t}lg" inputmode="decimal" value="${esc(lg || (X.largoDe(m, cod) || ''))}" placeholder="${rq ? 'Necesario para calcular los metros' : 'Para calcular los metros'}"><div class="muted sm" style="margin-top:2px">${rq ? 'Los rollos se cuentan en rollos y se convierten a metros con este largo. Queda guardado para ese código.' : 'El nombre del producto no trae el largo.'}</div>`;
}
const fmtSel = (m, fmt, t, dis) => { const fs = P.formatosDe(m); if (fs.length < 2) return ''; return `<label class="f2" for="cq_fmt_${t}">Presentación${X.TQ('cp-fmt', 'Ayuda: presentación y metros')}</label><select class="in" id="cq_fmt_${t}" data-cp="${t}fmt" ${dis}>${fs.map(k => `<option value="${k}" ${k === fmt ? 'selected' : ''}>${esc(P.fmtTxt(k))}</option>`).join('')}</select>`; };

/* ---------- calculadora (A granel / Empaquetado) ---------- */
const nuevoPc = (fmt, cod) => { const fi = X.fichaOf(cod); return { open: false, modo: fi && fi.up > 0 && !P.esRollo(fmt) ? 'emp' : 'gr', gr: { a: '', b: '', c: '' }, emp: { a: fi && fi.up > 0 ? String(fi.up) : '', b: '', c: '', d: '' } }; };
const pcCampos = (modo, fmt) => { const w = palabra(fmt), W = w[0].toUpperCase() + w.slice(1); return modo === 'emp'
  ? [['a', `Unidades por paquete`, '1°'], ['b', 'Paquetes por pata (hacia el lado)', '2°'], ['c', 'Filas hacia arriba', '3°'], ['d', 'Paquetes sueltos', '+']]
  : [['a', `${W} por pata (hacia el lado)`, '1°'], ['b', 'Filas apiladas (hacia arriba)', '2°'], ['c', `${W} sueltos`, '+']]; };
const pcTotal = pc => P.calcPres({ modo: pc.modo, gr: pc.gr, emp: pc.emp });
function pcFormula(pc) {
  const n = v => num(v), g = pc.gr, e = pc.emp;
  if (pc.modo === 'emp') return n(e.a) > 0 ? `${fm(n(e.a))} × (${fm(n(e.b))} × ${fm(n(e.c))} + ${fm(n(e.d))})` : '';
  return n(g.a) || n(g.b) || n(g.c) ? `${fm(n(g.a))} × ${fm(n(g.b))} + ${fm(n(g.c))}` : '';
}
// Dibujo del rack visto de frente: columnas = patas hacia el lado, filas = hacia arriba, amarillo = sueltos.
function pcSvg(pc, fmt) {
  const emp = pc.modo === 'emp', cols = Math.min(12, Math.round(num(emp ? pc.emp.b : pc.gr.a))), fil = Math.min(8, Math.round(num(emp ? pc.emp.c : pc.gr.b))), sl = Math.min(12, Math.round(num(emp ? pc.emp.d : pc.gr.c)));
  if (!(cols > 0 && fil > 0) && !(sl > 0)) return '<div class="muted sm" style="text-align:center;padding:10px">Completa los datos y aquí verás el dibujo.</div>';
  const R = 9, G = 3, W = Math.max(cols, sl, 1) * (2 * R + G) + 8, H = (fil + (sl ? 1 : 0)) * (2 * R + G) + 8; let s = '';
  for (let r = 0; r < fil; r++) for (let k = 0; k < cols; k++) s += `<circle cx="${4 + R + k * (2 * R + G)}" cy="${H - 4 - R - r * (2 * R + G)}" r="${R}" class="cq-d1"/>`;
  for (let k = 0; k < sl; k++) s += `<circle cx="${4 + R + k * (2 * R + G)}" cy="${H - 4 - R - fil * (2 * R + G)}" r="${R}" class="cq-d2"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" style="width:${Math.min(260, Math.round(W * 3.2))}px" class="cq-draw" role="img" aria-label="Dibujo del ${emp ? 'pallet' : 'rack'}">${s}</svg><div class="muted sm" style="text-align:center">${emp ? 'Cada círculo es un paquete' : 'Cada círculo es ' + (palabra(fmt) === 'rollos' ? 'un rollo' : 'un tubo')} · <span class="cq-sw"></span> sueltos${(num(emp ? pc.emp.b : pc.gr.a) > 12 || num(emp ? pc.emp.c : pc.gr.b) > 8) ? ' · dibujo recortado' : ''}</div>`;
}
function pcRes(pc, fmt) { const t = pcTotal(pc), fo = pcFormula(pc); return `<div class="cq-pcr"><div class="cq-pct"><span class="muted sm">Total</span><b>${t > 0 ? fm(t) : '—'}</b><span class="muted sm">${palabra(fmt)}</span></div>${fo ? `<div class="muted sm" style="text-align:center">${fo} = <b>${fm(t)}</b></div>` : ''}${pcSvg(pc, fmt)}</div>`; }
function pcHtml(pc, fmt, t, objetivo) {
  const modos = [['gr', 'A granel'], ['emp', 'Empaquetado']], campos = pcCampos(pc.modo, fmt);
  return `<div class="cq-calc" id="cq_pc_${t}"><div class="row sp"><b class="sm">Calculadora${X.TQ('cp-calc', 'Ayuda: calculadora')}</b><button class="btn ghost sm" data-a="cp:pcx" data-t="${t}">Cerrar</button></div>
  <div class="seg" style="margin:6px 0" role="group" aria-label="Modo">${modos.map(([k, l]) => `<button data-a="cp:pcm" data-t="${t}" data-v="${k}" aria-pressed="${pc.modo === k}">${l}</button>`).join('')}</div>
  <div class="muted sm" style="margin-bottom:6px">${pc.modo === 'emp' ? 'Para productos empaquetados: unidades por paquete → paquetes por pata → filas hacia arriba, más los paquetes sueltos.' : 'Contados uno a uno: los de una pata (hacia el lado) × las filas apiladas (hacia arriba), más los sueltos.'} El resultado llena <b>${objetivo}</b> solo.</div>
  <div class="cq-g2">${campos.map(([k, l, o]) => `<div><label class="f2" style="margin-top:0" for="pc_${t}_${k}"><span class="cq-o">${o}</span> ${l}</label><input class="in" id="pc_${t}_${k}" data-cp="pc_${t}_${k}" inputmode="numeric" value="${esc(pc[pc.modo][k] ?? '')}"></div>`).join('')}</div>
  <div id="cq_pcres_${t}">${pcRes(pc, fmt)}</div></div>`;
}

/* ---------- LLEGADA (producción heredada) ---------- */
const nuevoF = (m, d) => { const cod = d ? d.cod || '' : lastCod(m) || '', fmt = defFmt(m, cod, d && d.fmt); return { maq: m, cod, cond: d ? d.cond || '' : '', sinP: d ? !!d.sinP : false, parcial: d ? d.parcial ?? '' : '', contado: d ? d.contado ?? '' : '', asnP: d ? d.asnP || '' : '', obs: d ? d.obs || '' : '', fmt, pc: nuevoPc(fmt, cod) }; };
function calcH(f) {
  const cf = cfg(), uh = X.uhOf(f.maq, f.cod), peso = X.tipoDe(f.maq, f.cod) === 'rollo' ? 0 : X.pesoOf(f.cod, f.mat);
  return { ...P.calcHeredada({ parcial: f.parcial, contado: f.contado, sinParcial: f.sinP, cond: !!f.cond, uh, peso, vent: cf.ventana, crit: cf.crit, aten: cf.aten }), uh, peso };
}
function calcHtml(f) {
  const r = calcH(f), cf = cfg(), x = P.ESTADO[r.est] || P.ESTADO.incompleto, ro = X.tipoDe(f.maq, f.cod) === 'rollo';
  const cel = (l, v, s) => `<div><div class="muted" style="font-size:10.5px;font-weight:700">${l}</div><div style="font-size:17px;font-weight:800">${v}</div>${s ? `<div class="muted" style="font-size:10.5px">${s}</div>` : ''}</div>`;
  return `<div class="cq-res" style="background:${bgVar(x.k)}"><div class="row sp" style="margin-bottom:6px"><b class="sm">Resultado</b>${pillE(r.est)}</div>
  <div class="cq-g2">${cel('Estándar de la ventana (' + cf.ventana + ' min)', r.sv ? fm(r.sv, 0) + (ro ? ' rollos' : ' u') : '—', r.uh > 0 ? fm(r.uh, 0) + (ro ? ' rollos/h' : ' u/h') : '')}${cel('Heredado', r.her === null ? '—' : fm(r.her, 0) + (ro ? ' rollos' : ' u'), 'contado − ASN parcial')}${cel('Recibido', r.pct === null ? '—' : P.fpct(r.pct), 'heredado ÷ estándar')}${cel('Faltante', r.falta === null ? '—' : fm(r.falta, 0) + (ro ? ' rollos' : ' u'), r.faltaKg ? fm(r.faltaKg, 0) + ' kg' : '')}</div>${r.est === 'neg' ? '<div class="sm" style="margin-top:6px;color:var(--warn)"><b>El rack contado es menor que el ASN parcial.</b> Revisa las cantidades.</div>' : ''}${r.est === 'sinstd' ? '<div class="sm muted" style="margin-top:6px">Esta máquina no tiene estándar para ese código: no se calcula el % recibido.</div>' : ''}</div>`;
}
function hAlertas(f) {
  const out = []; if (f.cond && !f.cod) return out;
  const rc = rendCod(f.maq, st().h), a = P.alertaCodRend(f.cod, rc); if (a) out.push(a);
  const b = P.alertaMaqCod(f.cod, f.maq, X.fichaOf(f.cod), X.stdTiene(f.maq, f.cod)); if (b) out.push(b);
  if (!f.sinP && !f.cond) {
    out.push(...P.alertaHeredada({ parcial: f.parcial, contado: f.contado, ficha: X.fichaOf(f.cod), fmt: f.fmt, tol: cfg().tolRack }));
    out.push(...P.alertaFormato({ fmt: f.fmt, tipo: X.tipoDe(f.maq, f.cod) }));
    const r = calcH(f); if (r.est === 'sinstd') out.push(`${f.maq} no tiene estándar para el código ${f.cod}: no se calcula el % recibido.`);
  }
  const d = fichaDet(f.maq, st().h); if (d && !f.cond && !f.sinP) out.push(`En Fichas de Parámetros ${f.maq} aparece detenida (${d.motivo || 'sin motivo'}).`);
  const rd = rendDet(f.maq, st().h); if (rd && !f.cond && !f.sinP) out.push(`El Reporte de rendimiento marca ${f.maq} detenida (${rd.motivo || 'sin motivo'}).`);
  return out;
}
function hSheet() {
  const c = st(), f = c.f, dis = editable() ? '' : 'disabled', ro = X.tipoDe(f.maq, f.cod) === 'rollo' || P.esRollo(f.fmt);
  return `<div class="cq-ov" data-a="cp:hx"></div><section class="cq-sh" id="cphf" role="dialog" aria-modal="true" aria-label="Llegada ${f.maq}"><div class="cq-grab"></div>
  <div class="row sp"><h3 style="font-size:16px">${f.maq} · llegada${X.TQ('cp-hered', 'Ayuda: heredada')}</h3><button class="cq-x" data-a="cp:hx" aria-label="Cerrar">${X.ic('x')}</button></div>
  <div class="muted sm">${dmy(c.fecha)} · ${hLabel(c.h)}</div>
  ${!editable() ? '<div class="winl" style="margin-top:8px">Identifícate para guardar.</div>' : ''}
  <label class="f2" for="cpmot">Condición operativa${X.TQ('cp-cond', 'Ayuda: condiciones')}</label><select class="in" id="cpmot" data-cp="hmot" ${dis}>${optMot(f.cond)}</select>
  <div class="muted sm" style="margin-top:2px">${f.cond ? 'Con una condición, la máquina no entra en los promedios de Recibido %. Código y cantidades son opcionales.' : 'Déjalo en «Producción normal» si la máquina venía produciendo.'}</div>
  <label class="f2" for="cpcod">Código del producto${f.cond ? ' (opcional)' : ''}</label><input class="in" id="cpcod" data-cp="hcod" inputmode="numeric" autocomplete="off" value="${esc(f.cod || '')}" ${dis}><div id="cq_hprod">${codInfo(f.maq, f.cod)}</div>
  <div id="cq_hfmt">${fmtSel(f.maq, f.fmt, 'h', dis)}</div>
  <label class="f2 cq-chk"><input type="checkbox" data-cp="hsinp" ${f.sinP ? 'checked' : ''} ${dis}> No había ASN parcial al llegar${X.TQ('cp-sinp', 'Ayuda: sin ASN parcial')}</label><div class="muted sm">Partida de planta, cambio de producto o máquina detenida: la heredada queda en 0 sin alerta.</div>
  ${f.sinP ? '' : `<div class="cq-g2"><div><label class="f2" for="cppar">ASN parcial (sistema)</label><input class="in" id="cppar" data-cp="hpar" inputmode="numeric" value="${esc(f.parcial ?? '')}" ${dis}></div><div><label class="f2" for="cpcon">Contado en el rack</label><div class="row" style="gap:6px"><input class="in" id="cpcon" data-cp="hcon" inputmode="numeric" value="${esc(f.contado ?? '')}" ${dis} style="flex:1;min-width:0"><button class="cq-calcb" data-a="cp:pco" data-t="h" aria-label="Calculadora" ${dis}>${X.ic('calc')}</button></div></div></div>
  ${f.pc.open ? pcHtml(f.pc, f.fmt, 'h', 'el contado') : ''}
  <label class="f2" for="cpasn">N° de ASN parcial (opcional)</label><input class="in" id="cpasn" data-cp="hasn" inputmode="numeric" autocomplete="off" value="${esc(f.asnP || '')}" ${dis}>`}
  <div id="cpcalc" style="margin-top:10px">${calcHtml(f)}</div><div id="cpal">${alHtml(hAlertas(f))}</div>
  <label class="f2" for="cpobs">Observaciones</label><textarea class="in" id="cpobs" data-cp="hobs" rows="2" ${dis}>${esc(f.obs || '')}</textarea>
  ${editable() ? `<div class="row" style="margin-top:12px"><button class="btn" style="flex:1" data-a="cp:hs">Guardar llegada</button>${hData(f.maq) ? `<button class="btn ghost" data-a="cp:hd">Quitar</button>` : ''}</div>` : ''}</section>`;
}
const hEstK = d => { const e = d && d.calc ? d.calc.est : ''; return e === 'crit' ? 'bad' : e === 'aten' || e === 'neg' ? 'warn' : e === 'ok' ? 'ok' : 'mut'; };
function tiles(modo) {
  return NAVES.map(n => { const ms = n.ms.filter(m => vigenteMaq(m)); if (!ms.length) return '';
    return `<div class="cq-nave"><div class="cq-nt">${n.n}</div><div class="cq-tiles">${ms.map(m => {
      if (modo === 'h') { const d = hData(m), r = d && d.calc, k = d ? hEstK(d) : 'pend';
        const sub = !d ? 'Pendiente' : d.cond ? esc(d.cond) : d.sinP ? 'Sin parcial' : r && r.est === 'sinstd' ? 'Sin estándar' : r && r.pct !== null ? P.fpct(r.pct) : r && r.est === 'neg' ? 'Revisar' : fm(r && r.her, 0);
        return `<button class="cq-tile cq-${k}" data-a="cp:ho" data-m="${m}" aria-label="${m}: ${sub}"><b>${m}</b><span>${sub}</span></button>`; }
      const A = P.vivos(asnsMaq(m)), her = hData(m), sel = st().af && st().af.maq === m, k = A.length ? 'ok' : her && her.cond ? 'cond' : 'pend';
      return `<button class="cq-tile cq-${k}${sel ? ' cq-sel' : ''}" data-a="cp:am" data-m="${m}" aria-pressed="${!!sel}" aria-label="${m}: ${A.length} ASN"><b>${m}</b><span>${A.length ? A.length + ' ASN' : her && her.cond ? esc(her.cond) : 'Sin ASN'}</span></button>`; }).join('')}</div></div>`; }).join('');
}
function vHered() {
  const c = st(), cf = cfg(); let h = '';
  const ms = maqsVig(), rows = ms.map(m => hData(m)).filter(Boolean);
  const pr = P.promRecibido(rows), crit = rows.filter(r => r.calc && r.calc.est === 'crit').length;
  h += `<div class="card"><div class="row sp"><h3>Llegada de producción heredada${X.TQ('cp-hered', 'Ayuda: heredada')}</h3><span class="muted sm">${rows.length} de ${ms.length}</span></div><div class="bar-track" style="margin:8px 0"><div class="bar-fill" style="width:${ms.length ? Math.round(rows.length / ms.length * 100) : 0}%;background:var(--sec)"></div></div>
  <div class="kpis" style="grid-template-columns:repeat(3,1fr)"><div class="kpi ${pr.pct === null ? '' : colorK(P.colorEst(pr.pct, cf))}"><b>${pr.pct === null ? '—' : P.fpct(pr.pct)}</b>Recibido planta</div><div class="kpi ${crit ? 'k-r' : ''}"><b>${crit}</b>Críticas</div><div class="kpi"><b>${rows.length}</b>Ingresadas</div></div>
  <div class="muted sm" style="margin-top:8px">Recibido = (contado en el rack − ASN parcial) ÷ estándar de ${cf.ventana} min. Crítica bajo ${cf.crit}%, atención bajo ${cf.aten}%.</div></div>`;
  if (!puedeRegistrar()) h += loginCard();
  h += `<div class="card"><div class="muted sm" style="margin-bottom:6px">Toca una máquina para ingresar su llegada. Verde = dentro, amarillo = atención, rojo = crítica.</div>${tiles('h')}</div>`;
  return h + (c.open && c.f ? hSheet() : '');
}

/* ---------- REGISTRAR (ASN) ---------- */
const nuevoAf = (m, ant) => { const cod = m ? (ant && ant.cod) || lastCod(m) : '', fmt = m ? defFmt(m, cod, ant && ant.fmt) : 'rack'; return { maq: m || '', tp: ant && ant.tp && ant.tp !== 'termino' && ant.tp !== 'cierre' ? ant.tp : 'rack', fmt, fmtMan: false, asn: '', cod, u: '', lg: '', obs: '', pc: nuevoPc(fmt, cod) }; };
const ultimoAsn = m => P.vivos(asnsMaq(m)).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)))[0] || null;
function asnAvisos(af) {
  const out = [], c = st(), h = c.h; if (!af.maq) return out;
  const her = hData(af.maq, h), A = asnsMaq(af.maq, h), codHer = her && her.cod, fi = X.fichaOf(af.cod);
  const fake = { id: '__nuevo', cod: af.cod, tp: af.tp, at: '9', u: af.u, asn: af.asn };
  const x = P.alertasCodigoAsn([...A, fake], codHer)['__nuevo']; if (x) out.push(x);
  const b = P.alertaMaqCod(af.cod, af.maq, fi, X.stdTiene(af.maq, af.cod)); if (b) out.push(b);
  out.push(...P.alertaCantidad({ u: af.u, tp: af.tp, fmt: af.fmt, ficha: fi, uh: X.uhOf(af.maq, af.cod), horas: horasDe(h), tol: cfg().tolRack }));
  out.push(...P.alertaFormato({ fmt: af.fmt, tipo: af.cod ? X.tipoDe(af.maq, af.cod) : '' }));
  out.push(...P.alertaSecuencia({ tp: af.tp, her, previos: P.vivos(A), now: X.now(), fecha: c.fecha, h }));
  if (af.cod && !X.uhOf(af.maq, af.cod) && X.nomDe(af.cod)) out.push(`${af.maq} no tiene estándar para el código ${af.cod}: este ASN no entra en el cumplimiento.`);
  const d = fichaDet(af.maq, h); if (d && (af.tp === 'rack' || af.tp === 'comp')) out.push(`En Fichas de Parámetros ${af.maq} aparece detenida (${d.motivo || 'sin motivo'}), pero estás registrando producción.`);
  const rd = rendDet(af.maq, h); if (rd && (af.tp === 'rack' || af.tp === 'comp')) out.push(`El Reporte de rendimiento marca ${af.maq} detenida (${rd.motivo || 'sin motivo'}).`);
  const dup = String(af.asn || '').trim() && c.data.a.some(a => !a.anulado && String(a.asn).trim() === String(af.asn).trim()); if (dup) out.push(`El ASN ${af.asn} ya fue ingresado hoy.`);
  return out;
}
function qtyHtml(af) {
  const u = num(af.u), lg = lgEf(af.maq, af.cod, af.lg), m = P.metros(u, lg);
  if (!(u > 0)) return '';
  return `<div class="cq-live">${m ? `<b>${fm(m, 0)} m</b> <span class="muted">${fm(u, 0)} ${palabra(af.fmt)} × ${fm(lg, 0)} m</span>` : `<span class="muted">${fm(u, 0)} ${palabra(af.fmt)} · sin largo no se calculan los metros</span>`}</div>`;
}
function asnForm() {
  const c = st(), af = c.af, dis = editable() ? '' : 'disabled', ant = ultimoAsn(af.maq), her = hData(af.maq);
  const tipos = P.TIPOS_ASN.map(([k, l]) => [k, k === 'rack' ? P.nombreCompleto(af.fmt) : l]);
  return `<div class="card cq-form" id="cpaf"><div class="row sp"><h3 style="font-size:16px">${af.maq} · nuevo ASN${X.TQ('cp-asn', 'Ayuda: tipos de ASN')}</h3><button class="btn ghost sm" data-a="cp:ax">Cambiar máquina</button></div>
  ${her && her.cod ? `<div class="muted sm" style="margin-top:2px">Heredada: código ${esc(her.cod)}${her.cond ? ' · ' + esc(her.cond) : ''}</div>` : ''}
  ${ant ? `<button class="cq-igual" data-a="cp:igual" ${dis}>${X.ic('undo')} Mismo que el anterior <span class="muted">· ${esc(ant.cod || '')} · ${fm(toNum(ant.u), 0)} ${P.esRollo(ant.fmt) ? 'rollos' : 'u'}</span></button>` : ''}
  <label class="f2" for="cq_tp">Tipo de ASN</label><select class="in" id="cq_tp" data-cp="atp" ${dis}>${tipos.map(([k, l]) => `<option value="${k}" ${k === af.tp ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
  <div class="muted sm" id="cq_thint" style="margin-top:2px">${tipoHint(af.tp)}</div>
  <div id="cq_afmt">${fmtSel(af.maq, af.fmt, 'a', dis)}</div>
  <label class="f2" for="cpan">N° de ASN</label><input class="in" id="cpan" data-cp="aasn" inputmode="numeric" autocomplete="off" value="${esc(af.asn)}" ${dis}>
  <label class="f2" for="cpac">Código del producto</label><input class="in" id="cpac" data-cp="acod" inputmode="numeric" autocomplete="off" value="${esc(af.cod)}" ${dis}><div id="cq_aprod">${codInfo(af.maq, af.cod)}</div><div id="cq_alg">${largoHtml(af.maq, af.cod, af.fmt, af.lg, 'a')}</div>
  <label class="f2" for="cpu_q" id="cq_ql">Cantidad (${palabra(af.fmt)})</label><div class="row" style="gap:8px"><input class="in cq-big" id="cpu_q" data-cp="au" inputmode="numeric" value="${esc(af.u)}" ${dis} style="flex:1;min-width:0">${af.fmt === 'rollo' ? '' : `<button class="cq-calcb" data-a="cp:pco" data-t="a" aria-label="Calculadora" ${dis}>${X.ic('calc')}<span>Calcular</span></button>`}</div>
  <div id="cq_aqty">${qtyHtml(af)}</div>
  ${af.pc.open && af.fmt !== 'rollo' ? pcHtml(af.pc, af.fmt, 'a', 'la cantidad') : ''}
  <div id="cpal">${alHtml(asnAvisos(af))}</div>
  <label class="f2" for="cpao">Observaciones</label><textarea class="in" id="cpao" data-cp="aobs" rows="2" ${dis}>${esc(af.obs)}</textarea>
  ${editable() ? '<button class="btn full" style="margin-top:12px;background:var(--sec)" data-a="cp:as">Revisar y registrar</button>' : '<div class="muted sm" style="margin-top:8px">Identifícate para registrar.</div>'}</div>`;
}
const tipoHint = tp => ({ rack: 'Completo, tal como salió de la máquina.', comp: 'Lo que falta para completar el parcial que llegó (heredada).', cierre: 'Parcial que se deja entregado al cerrar el turno.', termino: 'Se terminó la orden: el próximo código será otro.' }[tp] || '');
function asnLista() {
  const c = st(), A = asnsHorario(c.h).slice().sort((a, b) => String(b.at).localeCompare(String(a.at))), dup = P.duplicados(A.filter(a => !a.anulado));
  const vivas = A.filter(a => !a.anulado), tot = vivas.reduce((s, a) => s + (toNum(a.u) || 0), 0);
  let h = `<div class="card"><div class="row sp"><h3>ASN del horario ${hLabel(c.h)}</h3>${X.pill('ok', vivas.length + ' ASN')}</div>`;
  if (!A.length) return h + '<div class="muted sm" style="margin-top:6px">Aún no hay ASN en este horario.</div></div>';
  const grupos = {}; A.forEach(a => { (grupos[a.maq] = grupos[a.maq] || []).push(a); });
  const cod = {}; P.LINEAS.forEach(m => { if (grupos[m]) { const her = hData(m); cod[m] = P.alertasCodigoAsn(grupos[m], her && her.cod); } });
  h += '<div class="cq-list">' + A.map(a => {
    const al = []; if (!a.anulado) { if (dup[a.id]) al.push('ASN repetido'); if (cod[a.maq] && cod[a.maq][a.id]) al.push('código distinto'); (a.alertas || []).filter(x => /supera|menos|no tiene|número entero|rollo|tubo/i.test(x)).length && al.push('cantidad o formato a revisar'); }
    const dt = a.at ? new Date(a.at) : null, hr = dt && !isNaN(dt) ? pad(dt.getHours()) + ':' + pad(dt.getMinutes()) : ''; const puede = esJefe() || (st().ses && a.porId === st().ses.id && c.fecha === hoyDoc().fecha);
    const fx = a.fmt || 'rack';
    return `<div class="cq-li ${a.anulado ? 'cq-anul' : ''}"><div class="row sp"><span><b>${esc(a.maq)}</b> <span class="muted">· ${esc(hr)} · ${esc(P.tipoTxt(a.tp, 1))}${fx !== 'rack' ? ' · ' + esc(P.fmtTxt(fx, 1)) : ''}</span></span><span><b>${fm(toNum(a.u), 0)}</b> <span class="muted">${P.esRollo(fx) ? 'rollos' : 'u'}</span>${a.m > 0 ? ` <span class="muted">· ${fm(a.m, 0)} m</span>` : ''}</span></div>
    <div class="sm">ASN <b>${esc(a.asn)}</b> · ${esc(a.cod || '')} <span class="muted">${esc(a.nombre || '')}</span></div>${al.length ? `<div class="cq-fl">${al.map(esc).join(' · ')}</div>` : ''}
    ${puede ? `<div class="row" style="margin-top:4px;justify-content:flex-end">${a.anulado ? (esJefe() ? `<button class="btn ghost sm" data-a="cp:ar" data-id="${esc(a.id)}">Restaurar</button>` : '') : `<button class="btn ghost sm" data-a="cp:an" data-id="${esc(a.id)}" aria-label="Anular ASN">Anular</button>`}</div>` : ''}</div>`;
  }).join('') + '</div></div>';
  return h;
}
function vDiario() {
  const c = st(); let h = '';
  const ac = P.avisoCierre(X.now(), hoyDoc().fecha, hoyDoc().h, cfg());
  if (ac && c.fecha === hoyDoc().fecha && c.h === hoyDoc().h) h += cierreBanner(ac);
  if (!puedeRegistrar()) h += loginCard();
  if (!c.af || !c.af.maq) h += `<div class="card"><h3>¿En qué máquina registras?${X.TQ('cp-asn', 'Ayuda: tipos de ASN')}</h3><div class="muted sm" style="margin:2px 0 6px">Toca la máquina. Verde = ya tiene ASN en este horario.</div>${tiles('a')}</div>`;
  else h += asnForm();
  return h + asnLista();
}
const cierreBanner = ac => `<div class="banner ${ac.pasado ? 'bad' : 'warn'}" role="alert">${X.ic('clock')}<div><b>${ac.pasado ? 'Ya es hora del cierre de turno' : 'Se acerca el cierre de turno'}</b>El ASN parcial de cierre se deja a las ${ac.hora}${ac.pasado ? '.' : ` (en ${ac.quedan} min).`} Regístralo como «Cierre de turno».<div class="row" style="margin-top:8px"><button class="btn sm" data-a="cp:cierre">Registrar cierre</button></div></div></div>`;

/* ---------- MI TURNO ---------- */
function vTurno() {
  const c = st(), ms = maqsVig(), rows = ms.map(m => hData(m)).filter(Boolean), falta = ms.filter(m => !hData(m)), d = totalesDe(c.h), pl = d.planta, cf = cfg();
  const pend = falta[0], ac = P.avisoCierre(X.now(), hoyDoc().fecha, hoyDoc().h, cfg()), esHoy = c.fecha === hoyDoc().fecha && c.h === hoyDoc().h;
  const pr = ms.length ? rows.length / ms.length : 0, R = 34, C2 = 2 * Math.PI * R;
  let h = '';
  if (ac && esHoy) h += cierreBanner(ac);
  if (!puedeRegistrar()) h += loginCard();
  h += `<div class="card cq-hero"><svg viewBox="0 0 80 80" class="cq-ring" aria-hidden="true"><circle cx="40" cy="40" r="${R}" class="cq-r0"/><circle cx="40" cy="40" r="${R}" class="cq-r1" stroke-dasharray="${(C2 * pr).toFixed(1)} ${C2.toFixed(1)}"/><text x="40" y="45" text-anchor="middle" class="cq-rt">${rows.length}/${ms.length}</text></svg>
  <div style="flex:1;min-width:0"><div class="muted sm">Llegada de producción heredada</div><b style="font-size:16px">${falta.length ? `Faltan ${falta.length} máquinas` : 'Llegada completa'}</b>${pend ? `<div class="muted sm">Sigue: <b>${pend}</b></div>` : '<div class="muted sm">Ahora registra los ASN.</div>'}</div></div>`;
  h += `<div class="row" style="gap:8px">${pend ? `<button class="btn" style="flex:1;background:var(--s-hered)" data-a="cp:ho" data-m="${pend}">${X.ic('inbox')} Ingresar ${pend}</button>` : `<button class="btn sec" style="flex:1" data-a="cp:tab" data-v="hered">${X.ic('inbox')} Ver llegada</button>`}<button class="btn" style="flex:1;background:var(--s-diario)" data-a="cp:tab" data-v="diario">${X.ic('plus')} Registrar ASN</button></div>`;
  h += `<div class="card"><div class="row sp"><h3>Cómo vamos${X.TQ('cp-tot', 'Ayuda: totales')}</h3><button class="btn ghost sm" data-a="cp:tab" data-v="tot">Ver totales</button></div>
  <div class="kpis" style="grid-template-columns:repeat(3,1fr)"><div class="kpi ${colorK(pl.est === 'ok' ? 'ok' : pl.est === 'aten' ? 'warn' : pl.est === 'crit' ? 'bad' : '')}"><b>${P.fpct(pl.pct)}</b>Cumplimiento</div><div class="kpi"><b>${pl.m !== null && pl.m !== undefined ? fm(pl.m / 1000, 1) : fm(pl.u, 0)}</b>${pl.m !== null && pl.m !== undefined ? 'Km producidos' : 'Unidades'}</div><div class="kpi"><b>${fm(pl.racks, 0)}</b>ASN</div></div>
  <div class="muted sm" style="margin-top:8px">Cumple desde ${cf.verde}%. Se actualiza solo cuando alguien registra.</div></div>`;
  return h;
}

/* ---------- TOTALES (visibles para todos) ---------- */
function vTot() {
  const c = st(), dia = c.tot === 'd', d = dia ? totalesDia() : totalesDe(c.h), cf = cfg(), jf = esJefe(), jor = jornadaMeta(c.h), pl = d.planta, enM = pl.m !== null && pl.m !== undefined;
  let h = `<div class="card"><div class="row sp"><h3>Totales de producción${X.TQ('cp-tot', 'Ayuda: totales')}</h3></div>
  <div class="seg" style="margin-top:8px" role="group"><button data-a="cp:tt" data-v="h" aria-pressed="${!dia}">Horario ${hLabel(c.h)}</button><button data-a="cp:tt" data-v="d" aria-pressed="${dia}">Día completo</button></div>
  ${!dia ? `<div class="row sp" style="margin-top:8px"><span class="sm muted">Jornada: <b>${d.horas} h</b>${jor === 'E' ? ' (especial)' : ''}</span>${jf ? `<button class="btn ghost sm" data-a="cp:jor">${jor === 'E' ? 'Volver a jornada normal' : 'Marcar jornada especial (12 h)'}</button>` : ''}</div>` : `<div class="muted sm" style="margin-top:8px">Suma de los horarios con datos.</div>`}
  <div class="kpis" style="grid-template-columns:repeat(3,1fr)"><div class="kpi ${colorK(pl.est === 'ok' ? 'ok' : pl.est === 'aten' ? 'warn' : pl.est === 'crit' ? 'bad' : '')}"><b>${P.fpct(pl.pct)}</b>Cumplimiento</div><div class="kpi"><b>${enM ? fm(pl.m, 0) : '—'}</b>Metros</div><div class="kpi"><b>${fm(pl.racks, 0)}</b>ASN</div></div>
  <div class="muted sm" style="margin-top:8px">Unidades contadas (tubos y rollos): <b>${fm(pl.u, 0)}</b>. ${pl.usaM ? `Se compara en metros contra el estándar (${fm(pl.stdM, 0)} m), así tubos y rollos son comparables.` : `Estándar de la planta: ${pl.std ? fm(pl.std, 0) + ' u' : '—'}${enM ? '' : ' · algún producto no tiene largo, por eso no hay metros totales'}.`} Cumple desde ${cf.verde}%, atención desde ${cf.amarillo}%. Las máquinas con condición operativa no entran.</div></div>`;
  const conPr = d.rows.filter(r => r.t.u || r.t.est === 'cond' || r.t.std);
  h += `<div class="card" style="padding:8px 10px"><div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Máq.</th><th class="n">ASN</th><th class="n">Unid.</th><th class="n">Metros</th><th class="n">Estándar</th><th>Cumpl.</th>${dia ? '' : '<th class="n">Heredada</th>'}</tr></thead><tbody>${d.rows.map(r => {
    const t = r.t, avis = !dia && t.cods && (t.aviso === 'sinhoras' || t.cods.length > 1);
    return `<tr><td><b>${r.maq}</b>${avis ? ` <button class="btn ghost sm" style="padding:2px 6px;min-height:0" data-a="cp:hm" data-m="${r.maq}">${t.aviso === 'sinhoras' ? 'Horas' : 'Cambio'}</button>` : ''}</td><td class="n">${fm(t.racks, 0)}</td><td class="n">${fm(t.u, 0)}</td><td class="n">${t.m > 0 ? fm(t.m, 0) : '—'}</td><td class="n">${t.std ? fm(t.std, 0) : '—'}</td><td>${t.pct !== null ? P.fpct(t.pct) + ' ' : ''}${pillC(t.est)}</td>${dia ? '' : `<td class="n">${t.her === null ? '—' : fm(t.her, 0)}</td>`}</tr>${!dia && t.aviso === 'sinhoras' ? `<tr><td colspan="7" style="color:var(--warn);font-size:11px">Hubo cambio de producto (${t.cods.map(esc).join(' → ')}) y no se indicaron las horas: se usó ${esc(t.top)} todo el turno.</td></tr>` : ''}${!dia && t.aviso === 'exceso' ? `<tr><td colspan="7" style="color:var(--warn);font-size:11px">Las horas indicadas superan la jornada de ${d.horas} h.</td></tr>` : ''}${c.hm && c.hm.maq === r.maq && !dia ? `<tr><td colspan="7">${hmForm(r)}</td></tr>` : ''}`;
  }).join('')}</tbody></table></div></div>`;
  h += `<div class="card"><h3>Producción vs estándar${dia ? ' del día' : ' del horario'}</h3><div class="muted sm">Barras en metros cuando se conoce el largo; si no, en unidades.</div><div style="margin-top:8px">${conPr.filter(r => r.t.std).map(r => { const t = r.t, M = t.m > 0 && t.stdM > 0, a = M ? t.m : t.u, b = M ? t.stdM : t.std, p = t.pct || 0, k = t.est === 'ok' ? 'ok' : t.est === 'aten' ? 'warn' : 'bad'; return `<div class="cpbar"><span class="cpl">${r.maq}</span><span class="cpt"><span class="cpf" style="width:${Math.min(100, p)}%;background:${colVar(k)}"></span></span><span class="cpv">${fm(a, 0)} / ${fm(b, 0)}${M ? ' m' : ''}</span></div>`; }).join('') || '<div class="muted sm">Sin datos para graficar.</div>'}</div></div>`;
  h += `<div class="row" style="gap:8px"><button class="btn sec" style="flex:1" data-a="cp:xl">${X.ic('dl')} Excel</button><button class="btn sec" style="flex:1" data-a="cp:pdf">PDF / imprimir</button></div>`;
  return h;
}
function hmForm(r) {
  const c = st(), cods = r.t.cods, meta = metaDe(c.h), hm = (meta && meta.horas && meta.horas[r.maq]) || {}, last = cods[cods.length - 1];
  return `<div class="card" style="margin:6px 0"><b class="sm">Horas de cada producto (${r.maq})</b><div class="muted sm">Indica hasta qué hora produjo cada código; lo que quede va al último (${esc(last)}). Jornada: ${c.hm.horas} h.${X.TQ('cp-cambio', 'Ayuda: cambio de producto')}</div>${cods.slice(0, -1).map(cd => `<label class="f2" for="hm_${cd}">${esc(cd)} · ${esc(X.nomDe(cd) || '')} (horas)</label><input class="in" id="hm_${cd}" data-cp="hm" data-c="${esc(cd)}" inputmode="decimal" value="${esc(c.hm.v[cd] ?? hm[cd] ?? '')}" ${esJefe() ? '' : 'disabled'}>`).join('')}<div class="muted sm" style="margin-top:6px">El último código (${esc(last)}) recibe: <b id="hmrest">${restoH()}</b> h.</div>${esJefe() ? '<div class="row" style="margin-top:8px"><button class="btn" data-a="cp:hms">Guardar horas</button><button class="btn ghost" data-a="cp:hmx">Cancelar</button></div>' : '<div class="muted sm">Solo el jefe define las horas.</div>'}</div>`;
}
function restoH() { const c = st(), u = Object.values(c.hm.v || {}).reduce((s, x) => s + (toNum(x) || 0), 0); return Math.max(0, c.hm.horas - u).toLocaleString('es-CL', { maximumFractionDigits: 2 }); }

/* ---------- confirmación («¿estás seguro?») y deshacer ---------- */
function confHtml() {
  const c = st(); if (!c.conf) return '';
  const dl = rows => `<dl class="cq-dl">${rows.filter(Boolean).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  let tit, body, av;
  if (c.conf.k === 'a') {
    const af = c.af, lg = lgEf(af.maq, af.cod, af.lg), u = num(af.u), m = P.metros(u, lg), pc = af.pc.open && pcTotal(af.pc) > 0 && pcTotal(af.pc) === u ? pcFormula(af.pc) : '';
    tit = '¿Registrar este ASN?'; av = asnAvisos(af);
    body = dl([['Máquina', esc(af.maq)], ['Tipo', esc(af.tp === 'rack' ? P.nombreCompleto(af.fmt) : P.tipoTxt(af.tp))], P.formatosDe(af.maq).length > 1 ? ['Presentación', esc(P.fmtTxt(af.fmt))] : null, ['N° de ASN', esc(af.asn)], ['Producto', `${esc(af.cod)}<br><span class="muted">${esc(X.nomDe(af.cod) || 'Sin descripción en el catálogo')}</span>`], ['Cantidad', `<b>${fm(u, 0)}</b> ${palabra(af.fmt)}${pc ? `<br><span class="muted">${pc}</span>` : ''}`], m ? ['Metros', `<b>${fm(m, 0)} m</b> <span class="muted">(${fm(u, 0)} × ${fm(lg, 0)} m)</span>`] : null, af.obs ? ['Observaciones', esc(af.obs)] : null]);
  } else {
    const f = c.f, r = calcH(f);
    tit = '¿Guardar esta llegada?'; av = hAlertas(f); if (r.est === 'neg') av = ['El contado es menor que el ASN parcial: la heredada queda negativa.', ...av];
    body = dl([['Máquina', esc(f.maq)], f.cond ? ['Condición', esc(f.cond)] : null, f.cod ? ['Producto', `${esc(f.cod)}<br><span class="muted">${esc(X.nomDe(f.cod) || '')}</span>`] : null, f.sinP ? ['ASN parcial', 'No había'] : isNaN(toNum(f.parcial)) ? null : ['ASN parcial', fm(toNum(f.parcial), 0)], f.sinP || isNaN(toNum(f.contado)) ? null : ['Contado', fm(toNum(f.contado), 0)], ['Heredado', r.her === null ? '—' : `<b>${fm(r.her, 0)}</b>`], r.pct !== null ? ['Recibido', `<b>${P.fpct(r.pct)}</b> ${pillE(r.est)}`] : null]);
  }
  return `<div class="cq-ov cq-ov2" data-a="cp:cx"></div><section class="cq-sh cq-cf" role="alertdialog" aria-modal="true" aria-label="${tit}"><div class="cq-grab"></div><h3 style="font-size:17px">${tit}</h3><div class="muted sm" style="margin:2px 0 8px">Revisa los datos antes de confirmar.</div>${body}${av.length ? alHtml(av, 'Revisa estos avisos (puedes registrar igual)') : ''}
  <div class="row" style="margin-top:12px;gap:8px"><button class="btn sec" style="flex:1" data-a="cp:cx">Volver y corregir</button><button class="btn" style="flex:1;background:var(--sec)" data-a="cp:ok" id="cq_ok">Sí, ${c.conf.k === 'a' ? 'registrar' : 'guardar'}</button></div></section>`;
}
const snackHtml = () => { const u = st().undo; return u && Date.now() < u.until ? `<div class="cq-snack" role="status"><span>${esc(u.txt)}</span><button data-a="cp:undo">Deshacer</button></div>` : ''; };

/* ---------- vista ---------- */
export function vCp(bar) {
  const c = st();
  let h = bar('Control de producción', `Documento ${dmy(c.fecha)} · Horario ${c.h}`, { back: 'panel', backIcon: 'grid', backLabel: 'Ir al Panel de Planta' });
  h += `<main id="cpmain" class="cq" style="--sec:${SEC[c.tab] || SEC.turno};--s-hered:${SEC.hered};--s-diario:${SEC.diario}">`;
  h += `<nav class="cq-tabs" aria-label="Secciones">${TABS.map(t => `<button data-a="cp:tab" data-v="${t[0]}" aria-current="${c.tab === t[0] ? 'page' : 'false'}" style="--tc:${SEC[t[0]]}">${X.ic(t[2])}<span>${t[1]}</span></button>`).join('')}</nav>`;
  h += ctxBar();
  if (c.tab === 'turno') { h += sesBar(); if (esJefe()) h += `<div class="row" style="justify-content:flex-end"><button class="btn ghost sm" data-a="cp:gest">${X.ic('lock')} Gestión</button></div>`; }
  if (!c.cargado) h += '<div class="note">Cargando…</div>';
  else if (c.tab === 'turno') h += vTurno(); else if (c.tab === 'hered') h += vHered(); else if (c.tab === 'diario') h += vDiario(); else if (c.tab === 'tot') h += vTot(); else h += vDesv();
  return h + snackHtml() + confHtml() + '</main>';
}

/* ---------- acciones ---------- */
const byId = id => document.getElementById(id);
const setHtml = (id, s) => { const e = byId(id); if (e) e.innerHTML = s; };
const repaintKeep = id => { X.S._keep = true; X.paint(); if (id) { const e = byId(id); if (e) { e.focus(); try { const n = e.value.length; e.setSelectionRange(n, n); } catch (x) { } } } };
const updH = () => { const c = st(); if (!c.f) return; setHtml('cpcalc', calcHtml(c.f)); setHtml('cpal', alHtml(hAlertas(c.f))); setHtml('cq_hprod', codInfo(c.f.maq, c.f.cod)); };
const updA = skipLg => { const c = st(), af = c.af; if (!af) return; setHtml('cpal', alHtml(asnAvisos(af))); setHtml('cq_aprod', af.maq ? codInfo(af.maq, af.cod) : ''); if (!skipLg) setHtml('cq_alg', largoHtml(af.maq, af.cod, af.fmt, af.lg, 'a')); setHtml('cq_aqty', qtyHtml(af)); const t = byId('cq_thint'); if (t) t.textContent = tipoHint(af.tp); };
// Si al cambiar el código cambia la presentación sugerida (p. ej. de tubo a rollo), se redibuja el formulario.
function nuevoCod(o, esH, v) {
  o.cod = v.trim(); let rep = false;
  if (!o.fmtMan) { const nf = defFmt(o.maq, o.cod, null); if (nf !== o.fmt) { o.fmt = nf; o.pc = { ...nuevoPc(nf, o.cod), open: o.pc.open && nf !== 'rollo' }; return true; } }
  // La calculadora elige sola el modo según la ficha (con unidades por paquete → Empaquetado), salvo que ya lo hayas cambiado a mano.
  if (!o.pc.man) { const au = nuevoPc(o.fmt, o.cod); if (au.modo !== o.pc.modo) { o.pc.modo = au.modo; rep = o.pc.open; } if (au.emp.a !== '' && !o.pc.emp.a) { o.pc.emp.a = au.emp.a; rep = rep || (o.pc.open && o.pc.modo === 'emp'); } }
  return rep;
}
function pcTarget(t, tot) { const c = st(), o = t === 'h' ? c.f : c.af; if (!o || !(tot > 0)) return; if (t === 'h') { o.contado = String(tot); const e = byId('cpcon'); if (e) e.value = String(tot); updH(); } else { o.u = String(tot); const e = byId('cpu_q'); if (e) e.value = String(tot); updA(true); } }
export function cpInput(t) {
  const c = st(), k = t.dataset.cp, v = t.value;
  if (k === 'hcod' && c.f) { if (nuevoCod(c.f, true, v)) return repaintKeep('cpcod'); return updH(); }
  if (k === 'hpar' && c.f) { c.f.parcial = v; return updH(); } if (k === 'hcon' && c.f) { c.f.contado = v; return updH(); }
  if (k === 'hasn' && c.f) { c.f.asnP = v; return; } if (k === 'hobs' && c.f) { c.f.obs = v; return; }
  if (k === 'aasn' && c.af) { c.af.asn = v; return updA(true); }
  if (k === 'acod' && c.af) { if (nuevoCod(c.af, false, v)) return repaintKeep('cpac'); return updA(); }
  if (k === 'aobs' && c.af) { c.af.obs = v; return; }
  if (k === 'au' && c.af) { c.af.u = v; return updA(true); }
  if (k === 'alg' && c.af) { c.af.lg = v; return updA(true); }
  if (k === 'hlg') return;
  const m = /^pc_([ah])_([a-d])$/.exec(k || '');
  if (m) { const o = m[1] === 'h' ? c.f : c.af; if (!o) return; o.pc[o.pc.modo][m[2]] = v; setHtml('cq_pcres_' + m[1], pcRes(o.pc, o.fmt)); return pcTarget(m[1], pcTotal(o.pc)); }
  if (k === 'hm' && c.hm) { c.hm.v[t.dataset.c] = v; const e = byId('hmrest'); if (e) e.textContent = restoH(); return; }
  return desvInput(t);
}
export function cpChange(t) {
  const c = st(), k = t.dataset.cp, v = t.value;
  if (k === 'lu') { c.lu = v; return; }
  if (k === 'hmot' && c.f) { c.f.cond = v; X.S._keep = true; X.paint(); return; }
  if (k === 'hsinp' && c.f) { c.f.sinP = t.checked; X.S._keep = true; X.paint(); return; }
  if (k === 'hfmt' && c.f) { c.f.fmt = v; c.f.fmtMan = true; c.f.pc = { ...nuevoPc(v, c.f.cod), open: c.f.pc.open }; return repaintKeep(); }
  if (k === 'afmt' && c.af) { c.af.fmt = v; c.af.fmtMan = true; c.af.pc = { ...nuevoPc(v, c.af.cod), open: c.af.pc.open && v !== 'rollo' }; return repaintKeep(); }
  if (k === 'atp' && c.af) { c.af.tp = v; return updA(true); }
  if (k === 'fecha') { if (!v || v > hoyDoc().fecha) { X.toast('No se puede elegir una fecha futura'); return X.paint(); } c.fecha = v; c.f = null; c.open = null; c.hm = null; c.af = null; c.conf = null; c.cargado = false; c.loaded = ''; suscribir(); X.paint(); return; }
  return desvInput(t, true);
}
function pideConfirmar(k) {
  const c = st(), q = quien(); if (!q) return X.toast('Identifícate primero');
  if (k === 'a') {
    const af = c.af;
    if (!af.maq) return X.toast('Elige la máquina'); if (!String(af.asn).trim()) return X.toast('Falta el N° de ASN'); if (!af.cod) return X.toast('Falta el código del producto');
    const u = toNum(af.u); if (!(u > 0)) return X.toast('Falta la cantidad');
    if (P.esRollo(af.fmt) && !(lgEf(af.maq, af.cod, af.lg) > 0)) return X.toast('Falta el largo del rollo (en metros)');
  } else {
    const f = c.f;
    if (!f.cond && !f.cod) return X.toast('Falta el código del producto');
    if (!f.sinP && !f.cond && (isNaN(toNum(f.parcial)) || isNaN(toNum(f.contado)))) return X.toast('Faltan el ASN parcial y la cantidad contada');
  }
  c.conf = { k }; X.S._keep = true; X.paint(); setTimeout(() => { const e = byId('cq_ok'); if (e) e.focus({ preventScroll: true }); }, 60);
}
async function guardarH() {
  const c = st(), f = c.f, q = quien(); if (!q) return X.toast('Identifícate primero');
  const r = calcH(f), lg = lgEf(f.maq, f.cod, '');
  const doc = clean({ tipo: 'h', fecha: c.fecha, h: c.h, maq: f.maq, cod: f.cod || '', nombre: X.nomDe(f.cod) || '', cond: f.cond || '', fmt: f.fmt || 'rack', sinP: !!f.sinP, parcial: f.sinP ? null : toNum(f.parcial), contado: f.sinP ? null : toNum(f.contado), asnP: f.asnP || '', obs: f.obs || '', alertas: hAlertas(f) || [],
    std: { uh: r.uh || null, peso: r.peso || null, vent: cfg().ventana, crit: cfg().crit, aten: cfg().aten, lg: lg || null }, calc: { her: r.her, sv: r.sv, pct: r.pct, falta: r.falta, faltaKg: r.faltaKg, est: r.est }, por: q.name, porId: q.id, t: q.t || '', at: X.iso() });
  await X.guardar(X.store().set('produccion', hid(c.fecha, c.h, f.maq), doc)); X.toast('Llegada guardada'); c.open = null; c.f = null; c.conf = null; X.paint();
}
function abrirH(m) {
  const c = st(); if (!puedeRegistrar()) return X.toast('Identifícate primero');
  const was = c.tab; c.tab = 'hered';
  c.open = m; c.f = nuevoF(m, hData(m)); c.conf = null; X.S._keep = was === 'hered'; X.paint();
}
async function guardarAsn() {
  const c = st(), af = c.af, q = quien(); if (!q) return X.toast('Identifícate primero');
  const u = toNum(af.u), lg = lgEf(af.maq, af.cod, af.lg), m = P.metros(u, lg), tot = pcTotal(af.pc), id = `a_${c.fecha}_${c.h}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const doc = clean({ tipo: 'a', fecha: c.fecha, h: c.h, maq: af.maq, tp: af.tp, fmt: af.fmt, asn: String(af.asn).trim(), cod: af.cod, nombre: X.nomDe(af.cod) || '', u, m: m || null, lg: lg || null,
    calc: af.pc.open && tot === u ? { modo: af.pc.modo, gr: af.pc.gr, emp: af.pc.emp } : null, obs: af.obs || '', alertas: asnAvisos(af), por: q.name, porId: q.id, t: q.t || '', at: X.iso(), anulado: false });
  await X.guardar(X.store().set('produccion', id, doc));
  if (!X.largoAuto(af.maq, af.cod) && num(af.lg) > 0 && num(af.lg) !== X.largoDe(af.maq, af.cod)) X.saveLargo(af.cod, num(af.lg));
  c.conf = null; const nx = nuevoAf(af.maq, { tp: af.tp, fmt: af.fmt, cod: af.tp === 'termino' ? '' : af.cod }); nx.cod = af.tp === 'termino' ? '' : af.cod; nx.fmtMan = af.fmtMan; c.af = nx;
  c.undo = { id, until: Date.now() + 8000, txt: `ASN ${doc.asn} registrado · ${fm(u, 0)} ${palabra(af.fmt)}${m ? ' · ' + fm(m, 0) + ' m' : ''}` }; clearTimeout(c.undoT); c.undoT = setTimeout(() => { c.undo = null; if (X.S.view === 'cp') { X.S._keep = true; X.paint(); } }, 8200);
  X.S._keep = true; X.paint(); setTimeout(() => { const e = byId('cpan'); if (e) e.focus({ preventScroll: true }); }, 80);
}
export async function cpClick(a, b) {
  const c = st(), v = b.dataset.v, m = b.dataset.m, t = b.dataset.t;
  if (a === 'cp:tab') { c.tab = v; c.open = null; c.f = null; c.hm = null; c.conf = null; if (v === 'desv') desvEnter(); X.S._keep = false; X.paint(); scrollTo(0, 0); return; }
  if (a === 'cp:ctx') { c.ctx = !c.ctx; X.S._keep = true; return X.paint(); }
  if (a === 'cp:h') { c.h = v; c.f = null; c.open = null; c.hm = null; c.af = null; c.conf = null; c.ctx = false; return X.paint(); }
  if (a === 'cp:ahora') { const hd = hoyDoc(); const ch = c.fecha !== hd.fecha; c.fecha = hd.fecha; c.h = hd.h; c.f = null; c.open = null; c.af = null; c.conf = null; c.ctx = false; if (ch) { c.cargado = false; c.loaded = ''; suscribir(); } return X.paint(); }
  if (a === 'cp:lt') { c.lt = v; document.querySelectorAll('[data-a="cp:lt"]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === v))); return; }
  if (a === 'cp:login') {
    const id = (byId('cpu') || {}).value || c.lu, pin = ((byId('cpp') || {}).value || '').trim();
    const u = users().find(x => x.id === id); c.err = '';
    if (!u) c.err = 'Elige tu nombre.'; else if (!/^\d{4}$/.test(pin)) c.err = 'La clave son 4 dígitos.'; else if (!c.lt && !(X.S.ses && X.S.ses.t)) c.err = 'Elige tu turno.'; else if ((await hashClave(u.id, pin)) !== u.hash) c.err = 'Clave incorrecta.';
    if (c.err) { X.S._keep = true; return X.paint(); }
    saveCpSes({ id: u.id, name: u.name, rol: u.rol, t: c.lt || (X.S.ses && X.S.ses.t) || '', until: expira(X.now()) }); c.lu = ''; X.toast('Hola, ' + u.name.split(' ')[0]); X.S._keep = true; return X.paint();
  }
  if (a === 'cp:out') { saveCpSes(null); return X.paint(); }
  if (a === 'cp:gest') { if (!esJefe()) return X.toast('Solo el jefe'); X.irGestion('prod'); return; }
  if (a === 'cp:ho') { if (m) return abrirH(m); return; }
  if (a === 'cp:hx') { c.open = null; c.f = null; c.conf = null; X.S._keep = true; return X.paint(); }
  if (a === 'cp:hs') return pideConfirmar('h');
  if (a === 'cp:hd') { if (!confirm('¿Quitar la llegada de ' + c.f.maq + '?')) return; await X.guardar(X.store().del('produccion', hid(c.fecha, c.h, c.f.maq))); c.open = null; c.f = null; X.toast('Quitada'); X.S._keep = true; return X.paint(); }
  if (a === 'cp:am') { c.af = nuevoAf(m, ultimoAsn(m)); if (c.pretp) { c.af.tp = c.pretp; c.pretp = null; } X.S._keep = true; X.paint(); setTimeout(() => { const e = byId('cpan'); if (e && puedeRegistrar()) e.focus({ preventScroll: true }); }, 80); return; }
  if (a === 'cp:ax') { c.af = null; X.S._keep = true; return X.paint(); }
  if (a === 'cp:cierre') { c.tab = 'diario'; if (c.af && c.af.maq) c.af.tp = 'cierre'; else c.pretp = 'cierre'; X.S._keep = false; X.paint(); scrollTo(0, 0); return; }
  if (a === 'cp:igual') {
    const ant = ultimoAsn(c.af.maq); if (!ant) return; const af = c.af;
    af.fmt = ant.fmt || af.fmt; af.fmtMan = true; af.cod = ant.cod || af.cod; af.u = String(ant.u ?? ''); af.lg = ant.lg && !X.largoAuto(af.maq, af.cod) ? String(ant.lg) : af.lg; af.pc = nuevoPc(af.fmt, af.cod);
    if (ant.calc && ant.calc.modo) { af.pc.modo = ant.calc.modo; af.pc.gr = { ...af.pc.gr, ...(ant.calc.gr || {}) }; af.pc.emp = { ...af.pc.emp, ...(ant.calc.emp || {}) }; }
    X.S._keep = true; return X.paint();
  }
  if (a === 'cp:pco') { const o = t === 'h' ? c.f : c.af; o.pc.open = !o.pc.open; X.S._keep = true; X.paint(); return; }
  if (a === 'cp:pcx') { const o = t === 'h' ? c.f : c.af; o.pc.open = false; X.S._keep = true; return X.paint(); }
  if (a === 'cp:pcm') { const o = t === 'h' ? c.f : c.af; o.pc.modo = v; o.pc.man = true; X.S._keep = true; X.paint(); return pcTarget(t, pcTotal(o.pc)); }
  if (a === 'cp:as') return pideConfirmar('a');
  if (a === 'cp:cx') { c.conf = null; X.S._keep = true; return X.paint(); }
  if (a === 'cp:ok') { if (!c.conf) return; return c.conf.k === 'a' ? guardarAsn() : guardarH(); }
  if (a === 'cp:undo') { const u = c.undo; if (!u) return; c.undo = null; clearTimeout(c.undoT); await X.guardar(X.store().del('produccion', u.id)); X.toast('ASN deshecho'); X.S._keep = true; return X.paint(); }
  if (a === 'cp:an' || a === 'cp:ar') {
    const id = b.dataset.id, an = a === 'cp:an'; if (an && !confirm('¿Anular este ASN? Queda guardado pero no suma.')) return;
    const q = quien(); await X.guardar(X.store().update('produccion', id, clean({ anulado: an, anPor: an ? q.name : '', anAt: an ? X.iso() : '' }))); return X.toast(an ? 'ASN anulado' : 'ASN restaurado');
  }
  if (a === 'cp:tt') { c.tot = v; c.hm = null; X.S._keep = true; return X.paint(); }
  if (a === 'cp:jor') { const cur = jornadaMeta(c.h), q = quien(); await X.guardar(X.store().set('produccion', mid(c.fecha, c.h), clean({ ...(metaDe(c.h) || {}), tipo: 'm', fecha: c.fecha, h: c.h, jor: cur === 'E' ? null : 'E', por: q.name, at: X.iso() }))); return X.toast(cur === 'E' ? 'Jornada normal' : 'Jornada especial de 12 h'); }
  if (a === 'cp:hm') { const meta = metaDe(c.h); c.hm = { maq: m, horas: horasDe(c.h), v: { ...((meta && meta.horas && meta.horas[m]) || {}) } }; X.S._keep = true; return X.paint(); }
  if (a === 'cp:hmx') { c.hm = null; X.S._keep = true; return X.paint(); }
  if (a === 'cp:hms') {
    const q = quien(), meta = metaDe(c.h) || {}, horas = { ...(meta.horas || {}) }, mm = c.hm.maq, o = {}; Object.entries(c.hm.v).forEach(([k, x]) => { const n = toNum(x); if (n > 0) o[k] = n; });
    horas[mm] = o; await X.guardar(X.store().set('produccion', mid(c.fecha, c.h), clean({ ...meta, tipo: 'm', fecha: c.fecha, h: c.h, horas, por: q.name, at: X.iso() }))); c.hm = null; X.toast('Horas guardadas'); return X.paint();
  }
  if (a === 'cp:xl') return exportarExcel();
  if (a === 'cp:pdf') return imprimir();
  return desvClick(a, b);
}
export { cpEnter, flushPend };
