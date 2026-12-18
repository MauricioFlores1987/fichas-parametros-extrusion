// Control de producción · pantallas: Heredada, Control diario y Totales. Desviaciones y Gestión están en cpdesv.js.
import { ymd, dmy, addDays, pad, toNum, HORARIOS } from './rules.js';
import * as P from './prod.js';
import { X, st, clean, esc, hid, mid, cfg, users, hashClave, loadCpSes, saveCpSes, expira, quien, puedeRegistrar, esJefe, hoyDoc, cpEnter, suscribir, flushPend, hData, asnsMaq, asnsHorario, metaDe, rendCod, rendDet, fichaDet, lastCod, vigenteMaq, pillE, pillC, colVar, bgVar, hLabel, fechaOk, totalesDe, totalesDia, horasDe, jornadaMeta, saveCfg } from './cpcore.js';
import { vDesv, desvClick, desvInput, desvEnter, exportarExcel, imprimir } from './cpdesv.js';

const TABS = [['hered', 'Heredada'], ['diario', 'Control diario'], ['tot', 'Totales'], ['desv', 'Desviaciones']];
const fm = P.fnum;

/* ---------- piezas ---------- */
function sesBar() {
  const s = st().ses;
  if (!s) return X.S.jefe ? `<div class="card row sp"><span class="sm"><b>${esc(X.S.jefe.name)}</b><br><span class="muted">Jefe de planta · sesión de jefe activa</span></span></div>` : '';
  const v = new Date(s.until - 60 * 60000);
  return `<div class="card row sp"><span class="sm"><b>${esc(s.name)}</b><br><span class="muted">${esc(P.ROLES[s.rol] || '')}${s.t ? ' · Turno ' + esc(s.t) : ''} · clave activa hasta ${pad(v.getHours())}:${pad(v.getMinutes())}</span></span><button class="btn sec sm" data-a="cp:out">Salir</button></div>`;
}
function loginCard() {
  const c = st(), us = users(), t = c.lt || (X.S.ses && X.S.ses.t) || '';
  return `<div class="card"><div class="row sp"><h3>Identifícate para registrar</h3>${X.TQ('cp-clave', 'Ayuda: clave de registrador')}</div><div class="muted sm" style="margin:2px 0 6px">Solo los registradores autorizados ingresan datos. La clave dura todo tu turno. Ver Totales y Desviaciones no requiere clave.</div>
  <label class="f2" for="cpu">Registrador</label><select class="in" id="cpu" data-cp="lu"><option value="">Elegir…</option>${us.map(u => `<option value="${esc(u.id)}" ${c.lu === u.id ? 'selected' : ''} ${u.hash ? '' : 'disabled'}>${esc(u.name)} · ${esc(P.ROLES[u.rol] || '')}${u.hash ? '' : ' (sin clave: la crea el jefe)'}</option>`).join('')}</select>
  <label class="f2" for="cpp">Clave de 4 dígitos</label><input class="in" id="cpp" type="password" inputmode="numeric" maxlength="4" autocomplete="off">
  <label class="f2">Turno</label><div class="seg" role="group" aria-label="Turno">${['1', '2', '3'].map(x => `<button data-a="cp:lt" data-v="${x}" aria-pressed="${t === x}">Turno ${x}</button>`).join('')}</div>
  ${c.err ? `<div class="err" style="margin-top:8px">${esc(c.err)}</div>` : ''}<button class="btn full" style="margin-top:10px" data-a="cp:login">Entrar</button></div>`;
}
function fechaCard() {
  const c = st(), hd = hoyDoc(), jf = esJefe();
  return `<div class="card"><div class="row" style="gap:8px;align-items:flex-end"><div style="flex:1"><label class="f2" style="margin-top:0" for="cpf">Documento (fecha)</label><input class="in" id="cpf" type="date" data-cp="fecha" value="${c.fecha}" max="${hd.fecha}" ${jf ? '' : 'disabled'}></div></div>
  <label class="f2">Horario</label><div class="seg" role="group" aria-label="Horario">${['N', 'M', 'T'].map(x => `<button data-a="cp:h" data-v="${x}" aria-pressed="${c.h === x}">${HORARIOS[x]}</button>`).join('')}</div>
  ${c.fecha !== hd.fecha || c.h !== hd.h ? `<div class="winl" style="margin-top:10px">Estás viendo ${c.fecha !== hd.fecha ? 'otro día' : 'otro horario'} (ahora corresponde ${dmy(hd.fecha)} · ${hd.h}).${esJefe() ? '' : ' Solo el jefe puede registrar días anteriores.'}<div class="row"><button class="btn sm" data-a="cp:ahora">Volver al horario actual</button></div></div>` : ''}</div>`;
}
const editable = () => puedeRegistrar() && (esJefe() || st().fecha === hoyDoc().fecha);
const codInfo = (m, cod) => {
  if (!cod) return ''; const nm = X.nomDe(cod), uh = X.uhOf(m, cod), fi = X.fichaOf(cod);
  const al = P.alertaMaqCod(cod, m, fi, X.stdTiene(m, cod));
  return `<div class="sm" style="margin-top:4px">${nm ? '<b>' + esc(nm) + '</b>' : '<span style="color:var(--warn)">Código no encontrado en el catálogo.</span>'}${uh > 0 ? ` · <span class="muted">estándar ${fm(uh, 0)} u/h</span>` : nm ? ' · <span class="muted">sin estándar en ' + m + '</span>' : ''}</div>${al ? `<div class="winl" style="margin-top:6px">${esc(al)}</div>` : ''}`;
};
const optMot = sel => `<option value="">— Producción normal —</option>${X.motivos().map(x => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('')}`;

/* ---------- HEREDADA ---------- */
function calcH(f) {
  const cf = cfg(), uh = X.uhOf(f.maq, f.cod), peso = X.pesoOf(f.cod, f.mat);
  return { ...P.calcHeredada({ parcial: f.parcial, contado: f.contado, sinParcial: f.sinP, cond: !!f.cond, uh, peso, vent: cf.ventana, crit: cf.crit, aten: cf.aten }), uh, peso };
}
function calcHtml(f) {
  const r = calcH(f), cf = cfg(), x = P.ESTADO[r.est] || P.ESTADO.incompleto;
  const cel = (l, v, s) => `<div><div class="muted" style="font-size:10.5px;font-weight:700">${l}</div><div style="font-size:17px;font-weight:800">${v}</div>${s ? `<div class="muted" style="font-size:10.5px">${s}</div>` : ''}</div>`;
  return `<div style="background:${bgVar(x.k)};border-radius:12px;padding:10px"><div class="row sp" style="margin-bottom:6px"><b class="sm">Resultado</b>${pillE(r.est)}</div>
  <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px">${cel('Estándar de la ventana (' + cf.ventana + ' min)', r.sv ? fm(r.sv, 0) + ' u' : '—', r.uh > 0 ? fm(r.uh, 0) + ' u/h' : '')}${cel('Heredado', r.her === null ? '—' : fm(r.her, 0) + ' u', 'contado − ASN parcial')}${cel('Recibido', r.pct === null ? '—' : P.fpct(r.pct), 'heredado ÷ estándar')}${cel('Faltante', r.falta === null ? '—' : fm(r.falta, 0) + ' u', r.faltaKg ? fm(r.faltaKg, 0) + ' kg' : '')}</div>${r.est === 'neg' ? '<div class="sm" style="margin-top:6px;color:var(--warn)"><b>El rack contado es menor que el ASN parcial.</b> Revisa las cantidades.</div>' : ''}${r.est === 'sinstd' ? '<div class="sm muted" style="margin-top:6px">Esta máquina no tiene estándar para ese código: no se calcula el % recibido.</div>' : ''}</div>`;
}
function hAlertas(f) {
  const out = []; if (f.cond && !f.cod) return '';
  const rc = rendCod(f.maq, st().h), a = P.alertaCodRend(f.cod, rc); if (a) out.push(a);
  const b = P.alertaMaqCod(f.cod, f.maq, X.fichaOf(f.cod), X.stdTiene(f.maq, f.cod)); if (b) out.push(b);
  const d = fichaDet(f.maq, st().h); if (d && !f.cond && !f.sinP) out.push(`En Fichas de Parámetros ${f.maq} aparece detenida (${d.motivo || 'sin motivo'}).`);
  return out;
}
function hForm() {
  const f = st().f, cf = cfg(), al = hAlertas(f) || [];
  const dis = !editable() ? 'disabled' : '';
  return `<div class="card" id="cphf"><div class="row sp"><h3>${f.maq} · ${dmy(st().fecha)} · ${st().h}</h3><button class="btn ghost sm" data-a="cp:hx">Cerrar</button></div>
  <label class="f2" for="cpmot">Condición operativa (si la hay)${X.TQ('cp-cond', 'Ayuda: condiciones')}</label><select class="in" id="cpmot" data-cp="hmot" ${dis}>${optMot(f.cond)}</select>
  <div class="muted sm" style="margin-top:2px">${f.cond ? 'Con una condición, la máquina no entra en los promedios de Recibido %. Código y cantidades son opcionales.' : 'Déjalo en «Producción normal» si la máquina venía produciendo.'}</div>
  <label class="f2" for="cpcod">Código del producto${f.cond ? ' (opcional)' : ''}</label><input class="in" id="cpcod" data-cp="hcod" inputmode="numeric" autocomplete="off" value="${esc(f.cod || '')}" ${dis}><div id="cpmsg">${codInfo(f.maq, f.cod)}</div>
  <label class="f2" style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-cp="hsinp" ${f.sinP ? 'checked' : ''} ${dis}> No había ASN parcial al llegar${X.TQ('cp-sinp', 'Ayuda: sin ASN parcial')}</label><div class="muted sm">Partida de planta, cambio de producto o máquina detenida: la heredada queda en 0 sin alerta.</div>
  ${f.sinP ? '' : `<div class="row" style="gap:8px"><div style="flex:1"><label class="f2" for="cppar">ASN parcial (sistema)</label><input class="in" id="cppar" data-cp="hpar" inputmode="numeric" value="${esc(f.parcial ?? '')}" ${dis}></div><div style="flex:1"><label class="f2" for="cpcon">Contado en el rack al llegar</label><input class="in" id="cpcon" data-cp="hcon" inputmode="numeric" value="${esc(f.contado ?? '')}" ${dis}></div></div>
  <label class="f2" for="cpasn">N° de ASN parcial (opcional)</label><input class="in" id="cpasn" data-cp="hasn" inputmode="numeric" autocomplete="off" value="${esc(f.asnP || '')}" ${dis}>`}
  <div id="cpcalc" style="margin-top:10px">${calcHtml(f)}</div><div id="cpal">${alHtml(al)}</div>
  <label class="f2" for="cpobs">Observaciones</label><textarea class="in" id="cpobs" data-cp="hobs" rows="2" ${dis}>${esc(f.obs || '')}</textarea>
  ${editable() ? `<div class="row" style="margin-top:10px"><button class="btn" style="flex:1" data-a="cp:hs">Guardar</button>${hData(f.maq) ? `<button class="btn ghost" data-a="cp:hd">Quitar</button>` : ''}</div>` : '<div class="muted sm" style="margin-top:8px">Identifícate para guardar.</div>'}</div>`;
}
const alHtml = al => al && al.length ? `<div class="winl" style="margin-top:8px"><b>Avisos (no impiden guardar):</b><ul style="margin:4px 0 0 16px;padding:0">${al.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
function vHered() {
  const c = st(), cf = cfg(); let h = '';
  const ms = P.LINEAS.filter(m => vigenteMaq(m)), rows = ms.map(m => hData(m)).filter(Boolean);
  const pr = P.promRecibido(rows), crit = rows.filter(r => r.calc && r.calc.est === 'crit').length;
  h += `<div class="card"><div class="row sp"><h3>Producción heredada${X.TQ('cp-hered', 'Ayuda: heredada')}</h3><span class="muted sm">${rows.length} de ${ms.length} máquinas</span></div><div class="bar-track" style="margin:8px 0"><div class="bar-fill" style="width:${ms.length ? Math.round(rows.length / ms.length * 100) : 0}%"></div></div>
  <div class="kpis" style="grid-template-columns:repeat(3,1fr)"><div class="kpi ${pr.pct === null ? '' : colorK(P.colorEst(pr.pct, cf))}"><b>${pr.pct === null ? '—' : P.fpct(pr.pct)}</b>Recibido planta</div><div class="kpi ${crit ? 'k-r' : ''}"><b>${crit}</b>Críticas</div><div class="kpi"><b>${rows.length}</b>Ingresadas</div></div>
  <div class="muted sm" style="margin-top:8px">Recibido = (contado en el rack − ASN parcial) ÷ estándar de ${cf.ventana} min. Crítica bajo ${cf.crit}%, atención bajo ${cf.aten}%.</div></div>`;
  if (!c.ses && !X.S.jefe) h += loginCard();
  h += `<div class="card" style="padding:6px 14px"><div class="muted sm" style="padding:6px 0">Toca una máquina para ingresar su heredada.</div>`;
  ms.forEach(m => {
    const d = hData(m), r = d && d.calc, open = c.open === m, cod = d && d.cod;
    h += `<div style="border-top:1px solid var(--line)"><button class="mrow" style="width:100%;border:0;background:transparent" data-a="cp:ho" data-m="${m}" aria-expanded="${open}"><span class="mmid"><b>${m}</b>${cod ? ` <span class="muted sm">${esc(cod)}</span>` : ''}<span class="muted sm" style="display:block">${d ? (d.cond ? esc(d.cond) : (d.sinP ? 'Sin ASN parcial' : `Heredado ${fm(r && r.her, 0)} · ${r && r.pct !== null ? P.fpct(r.pct) + ' de ' + fm(r.sv, 0) : '—'}`)) : 'Sin ingresar'}</span></span>${d ? pillE(r ? r.est : 'incompleto') : X.pill('mut', 'Pendiente')}</button>${open && c.f ? hForm() : ''}</div>`;
  });
  return h + '</div>';
}
const colorK = k => k === 'ok' ? 'k-v' : k === 'warn' ? 'k-a' : k === 'bad' ? 'k-r' : '';

/* ---------- CONTROL DIARIO ---------- */
const nuevoAf = m => ({ maq: m || '', tp: 'rack', asn: '', cod: m ? lastCod(m) : '', u: '', obs: '', calc: false, paq: '', upq: '', patas: '', alt: '' });
function asnAlertas(af) {
  const out = [], c = st(), h = c.h; if (!af.maq) return out;
  const her = hData(af.maq, h), A = asnsMaq(af.maq, h), codHer = her && her.cod;
  const fake = { id: '__nuevo', cod: af.cod, tp: af.tp, at: '9', u: af.u, asn: af.asn };
  const x = P.alertasCodigoAsn([...A, fake], codHer)['__nuevo']; if (x) out.push(x);
  const b = P.alertaMaqCod(af.cod, af.maq, X.fichaOf(af.cod), X.stdTiene(af.maq, af.cod)); if (b) out.push(b);
  const e = P.alertaRack(fake, X.fichaOf(af.cod), cfg().tolRack); if (e) out.push(e);
  const d = fichaDet(af.maq, h); if (d && (af.tp === 'rack' || af.tp === 'comp')) out.push(`En Fichas de Parámetros ${af.maq} aparece detenida (${d.motivo || 'sin motivo'}), pero estás registrando producción.`);
  const rd = rendDet(af.maq, h); if (rd && (af.tp === 'rack' || af.tp === 'comp')) out.push(`El Reporte de rendimiento marca ${af.maq} detenida (${rd.motivo || 'sin motivo'}).`);
  const dup = String(af.asn || '').trim() && c.data.a.some(a => !a.anulado && String(a.asn).trim() === String(af.asn).trim()); if (dup) out.push(`El ASN ${af.asn} ya fue ingresado hoy.`);
  return out;
}
function calcRackHtml(af) {
  const fi = X.fichaOf(af.cod), tot = P.calcRack(af);
  return `<div style="background:var(--navy-tint);border-radius:12px;padding:10px;margin-top:8px"><div class="row sp"><b class="sm">Calculadora de rack${X.TQ('cp-calc', 'Ayuda: calculadora')}</b><button class="btn ghost sm" data-a="cp:ac">Cerrar</button></div>
  <div class="muted sm" style="margin:2px 0 6px">Paquetes por pata × unidades por paquete × patas × altura. Lo que dejes vacío cuenta como 1 (menos los dos primeros).</div>
  <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px">${[['paq', 'Paquetes por pata'], ['upq', 'Unidades por paquete'], ['patas', 'Patas'], ['alt', 'Altura (paquetes)']].map(([k, l]) => `<div><label class="f2" style="margin-top:0" for="cr_${k}">${l}</label><input class="in" id="cr_${k}" data-cp="ac_${k}" inputmode="numeric" value="${esc(af[k])}"></div>`).join('')}</div>
  <div class="row sp" style="margin-top:8px"><span class="sm">Total: <b id="cptot">${tot ? fm(tot, 0) : '—'}</b> u</span>${fi && fi.ur ? `<span class="muted sm">Rack estándar de la ficha: <b>${fm(fi.ur, 0)}</b>${fi.up ? ' · ' + fm(fi.up, 0) + ' u/paquete' : ''}</span>` : ''}</div></div>`;
}
function asnForm() {
  const c = st(), af = c.af || (c.af = nuevoAf(c.open && P.LINEAS.includes(c.open) ? c.open : '')), dis = editable() ? '' : 'disabled';
  const ms = P.LINEAS.filter(m => vigenteMaq(m)), al = asnAlertas(af);
  const her = af.maq ? hData(af.maq) : null;
  return `<div class="card" id="cpaf"><div class="row sp"><h3>Registrar ASN${X.TQ('cp-asn', 'Ayuda: tipos de ASN')}</h3><span class="muted sm">${dmy(c.fecha)} · ${c.h}</span></div>
  <label class="f2" for="cpm">Máquina</label><select class="in" id="cpm" data-cp="am" ${dis}><option value="">Elegir…</option>${ms.map(m => `<option ${m === af.maq ? 'selected' : ''}>${m}</option>`).join('')}</select>
  ${her && her.cod ? `<div class="muted sm" style="margin-top:2px">Heredada: código ${esc(her.cod)}${her.cond ? ' · ' + esc(her.cond) : ''}</div>` : ''}
  <label class="f2">Tipo de ASN</label><div class="sel-list">${P.TIPOS_ASN.map(([k, l]) => `<button class="mrow" data-a="cp:atp" data-v="${k}" aria-pressed="${af.tp === k}" ${dis}><span class="mmid"><b>${l}</b></span></button>`).join('')}</div>
  <label class="f2" for="cpan">N° de ASN</label><input class="in" id="cpan" data-cp="aasn" inputmode="numeric" autocomplete="off" value="${esc(af.asn)}" ${dis}>
  <label class="f2" for="cpac">Código del producto</label><input class="in" id="cpac" data-cp="acod" inputmode="numeric" autocomplete="off" value="${esc(af.cod)}" ${dis}><div id="cpmsg">${af.maq ? codInfo(af.maq, af.cod) : ''}</div>
  <label class="f2" for="cpu">Unidades del ASN</label><div class="row" style="gap:8px"><input class="in" id="cpu" data-cp="au" inputmode="numeric" value="${esc(af.u)}" ${dis} style="flex:1">${af.calc ? '' : `<button class="btn sec sm" data-a="cp:ac" ${dis}>Calculadora</button>`}</div>
  ${af.calc ? calcRackHtml(af) : ''}
  <div id="cpal">${alHtml(al)}</div>
  <label class="f2" for="cpao">Observaciones</label><textarea class="in" id="cpao" data-cp="aobs" rows="2" ${dis}>${esc(af.obs)}</textarea>
  ${editable() ? '<button class="btn full" style="margin-top:10px" data-a="cp:as">Guardar ASN</button>' : '<div class="muted sm" style="margin-top:8px">Identifícate para registrar.</div>'}</div>`;
}
function vDiario() {
  const c = st(); let h = '';
  const ac = P.avisoCierre(X.now(), hoyDoc().fecha, hoyDoc().h, cfg());
  if (ac && c.fecha === hoyDoc().fecha && c.h === hoyDoc().h) h += `<div class="banner ${ac.pasado ? 'bad' : 'warn'}" role="alert">${X.ic('clock')}<div><b>${ac.pasado ? 'Ya es hora del cierre de turno' : 'Se acerca el cierre de turno'}</b>El ASN parcial de cierre se deja a las ${ac.hora}${ac.pasado ? '.' : ` (en ${ac.quedan} min).`} Regístralo como «Cierre de turno».</div></div>`;
  if (!puedeRegistrar()) h += loginCard();
  h += asnForm();
  const A = asnsHorario(c.h).slice().sort((a, b) => String(b.at).localeCompare(String(a.at))), dup = P.duplicados(A.filter(a => !a.anulado));
  const vivas = A.filter(a => !a.anulado), tot = vivas.reduce((s, a) => s + (toNum(a.u) || 0), 0);
  h += `<div class="card"><div class="row sp"><h3>ASN del horario ${c.h}</h3>${X.pill('ok', vivas.length + ' ASN · ' + fm(tot, 0) + ' u')}</div>`;
  if (!A.length) h += '<div class="muted sm" style="margin-top:6px">Aún no hay ASN en este horario.</div>';
  else {
    const grupos = {}; A.forEach(a => { (grupos[a.maq] = grupos[a.maq] || []).push(a); });
    const cod = {}; P.LINEAS.forEach(m => { if (grupos[m]) { const her = hData(m); cod[m] = P.alertasCodigoAsn(grupos[m], her && her.cod); } });
    h += `<div style="overflow-x:auto"><table class="tbl" style="margin-top:8px"><thead><tr><th>Hora</th><th>Máq.</th><th>Tipo</th><th>ASN</th><th>Código</th><th class="n">Unid.</th><th></th></tr></thead><tbody>${A.map(a => {
      const al = []; if (!a.anulado) { if (dup[a.id]) al.push('ASN repetido'); if (cod[a.maq] && cod[a.maq][a.id]) al.push('código distinto'); if (P.alertaRack(a, X.fichaOf(a.cod), cfg().tolRack)) al.push('rack distinto al estándar'); }
      const dt = a.at ? new Date(a.at) : null, hr = dt && !isNaN(dt) ? pad(dt.getHours()) + ':' + pad(dt.getMinutes()) : ''; const puede = esJefe() || (st().ses && a.porId === st().ses.id && c.fecha === hoyDoc().fecha);
      return `<tr style="${a.anulado ? 'opacity:.5;text-decoration:line-through' : ''}"><td>${esc(hr)}</td><td><b>${esc(a.maq)}</b></td><td>${esc(P.tipoTxt(a.tp, 1))}</td><td>${esc(a.asn)}${al.length ? `<div style="color:var(--warn);font-size:10.5px;text-decoration:none">${al.map(esc).join(' · ')}</div>` : ''}</td><td>${esc(a.cod || '')}</td><td class="n">${fm(toNum(a.u), 0)}</td><td>${puede ? (a.anulado ? (esJefe() ? `<button class="btn ghost sm" data-a="cp:ar" data-id="${esc(a.id)}">Restaurar</button>` : '') : `<button class="btn ghost sm" data-a="cp:an" data-id="${esc(a.id)}" aria-label="Anular ASN">Anular</button>`) : ''}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  }
  return h + '</div>';
}

/* ---------- TOTALES ---------- */
function vTot() {
  const c = st(), dia = c.tot === 'd', d = dia ? totalesDia() : totalesDe(c.h), cf = cfg(), jf = esJefe();
  const jor = jornadaMeta(c.h);
  let h = `<div class="card"><div class="row sp"><h3>Totales de producción${X.TQ('cp-tot', 'Ayuda: totales')}</h3></div>
  <div class="seg" style="margin-top:8px" role="group"><button data-a="cp:tt" data-v="h" aria-pressed="${!dia}">Horario ${c.h}</button><button data-a="cp:tt" data-v="d" aria-pressed="${dia}">Día completo</button></div>
  ${!dia ? `<div class="row sp" style="margin-top:8px"><span class="sm muted">Jornada: <b>${d.horas} h</b>${jor === 'E' ? ' (especial)' : ''}</span>${jf ? `<button class="btn ghost sm" data-a="cp:jor">${jor === 'E' ? 'Volver a jornada normal' : 'Marcar jornada especial (12 h)'}</button>` : ''}</div>` : `<div class="muted sm" style="margin-top:8px">Suma de los horarios con datos.</div>`}
  <div class="kpis" style="grid-template-columns:repeat(3,1fr)"><div class="kpi ${colorK(d.planta.est === 'ok' ? 'ok' : d.planta.est === 'aten' ? 'warn' : d.planta.est === 'crit' ? 'bad' : '')}"><b>${P.fpct(d.planta.pct)}</b>Cumplimiento</div><div class="kpi"><b>${fm(d.planta.u, 0)}</b>Unidades</div><div class="kpi"><b>${fm(d.planta.racks, 0)}</b>ASN</div></div>
  <div class="muted sm" style="margin-top:8px">Estándar de la planta: ${d.planta.std ? fm(d.planta.std, 0) + ' u' : '—'}. Cumple desde ${cf.verde}%, atención desde ${cf.amarillo}%. Las máquinas con condición operativa no entran.</div></div>`;
  const conPr = d.rows.filter(r => r.t.u || r.t.est === 'cond' || r.t.std);
  h += `<div class="card" style="padding:8px 10px"><div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Máq.</th><th class="n">ASN</th><th class="n">Unidades</th><th class="n">Estándar</th><th>Cumpl.</th>${dia ? '' : '<th class="n">Heredada</th>'}</tr></thead><tbody>${d.rows.map(r => {
    const t = r.t, avis = !dia && (t.aviso === 'sinhoras' || t.cods.length > 1);
    return `<tr><td><b>${r.maq}</b>${avis ? ` <button class="btn ghost sm" style="padding:2px 6px;min-height:0" data-a="cp:hm" data-m="${r.maq}">${t.aviso === 'sinhoras' ? 'Horas' : 'Cambio'}</button>` : ''}</td><td class="n">${fm(t.racks, 0)}</td><td class="n">${fm(t.u, 0)}</td><td class="n">${t.std ? fm(t.std, 0) : '—'}</td><td>${t.pct !== null ? P.fpct(t.pct) + ' ' : ''}${pillC(t.est)}</td>${dia ? '' : `<td class="n">${t.her === null ? '—' : fm(t.her, 0)}</td>`}</tr>${!dia && t.aviso === 'sinhoras' ? `<tr><td colspan="6" style="color:var(--warn);font-size:11px">Hubo cambio de producto (${t.cods.map(esc).join(' → ')}) y no se indicaron las horas: se usó ${esc(t.top)} todo el turno.</td></tr>` : ''}${!dia && t.aviso === 'exceso' ? `<tr><td colspan="6" style="color:var(--warn);font-size:11px">Las horas indicadas superan la jornada de ${d.horas} h.</td></tr>` : ''}${c.hm && c.hm.maq === r.maq && !dia ? `<tr><td colspan="6">${hmForm(r)}</td></tr>` : ''}`;
  }).join('')}</tbody></table></div></div>`;
  h += `<div class="card"><h3>Producción vs estándar${dia ? ' del día' : ' del horario'}</h3><div style="margin-top:8px">${conPr.filter(r => r.t.std).map(r => { const p = r.t.pct || 0, k = r.t.est === 'ok' ? 'ok' : r.t.est === 'aten' ? 'warn' : 'bad'; return `<div class="cpbar"><span class="cpl">${r.maq}</span><span class="cpt"><span class="cpf" style="width:${Math.min(100, p)}%;background:${colVar(k)}"></span></span><span class="cpv">${fm(r.t.u, 0)} / ${fm(r.t.std, 0)}</span></div>`; }).join('') || '<div class="muted sm">Sin datos para graficar.</div>'}</div></div>`;
  const tipos = {}; (dia ? ['N', 'M', 'T'].flatMap(x => asnsHorario(x)) : asnsHorario(c.h)).filter(a => !a.anulado).forEach(a => { tipos[a.tp] = (tipos[a.tp] || 0) + 1; });
  h += `<div class="card"><h3>ASN por tipo</h3><div class="row wrap" style="margin-top:6px">${P.TIPOS_ASN.map(([k, l]) => X.pill('mut', `${l}: ${tipos[k] || 0}`)).join('')}</div></div>`;
  h += `<div class="row" style="gap:8px"><button class="btn sec" style="flex:1" data-a="cp:xl">${X.ic('dl')} Excel</button><button class="btn sec" style="flex:1" data-a="cp:pdf">PDF / imprimir</button></div>`;
  return h;
}
function hmForm(r) {
  const c = st(), cods = r.t.cods, meta = metaDe(c.h), hm = (meta && meta.horas && meta.horas[r.maq]) || {}, last = cods[cods.length - 1];
  return `<div class="card" style="margin:6px 0"><b class="sm">Horas de cada producto (${r.maq})</b><div class="muted sm">Indica hasta qué hora produjo cada código; lo que quede va al último (${esc(last)}). Jornada: ${c.hm.horas} h.${X.TQ('cp-cambio', 'Ayuda: cambio de producto')}</div>${cods.slice(0, -1).map(cd => `<label class="f2" for="hm_${cd}">${esc(cd)} · ${esc(X.nomDe(cd) || '')} (horas)</label><input class="in" id="hm_${cd}" data-cp="hm" data-c="${esc(cd)}" inputmode="decimal" value="${esc(c.hm.v[cd] ?? hm[cd] ?? '')}" ${esJefe() ? '' : 'disabled'}>`).join('')}<div class="muted sm" style="margin-top:6px">El último código (${esc(last)}) recibe: <b id="hmrest">${restoH()}</b> h.</div>${esJefe() ? '<div class="row" style="margin-top:8px"><button class="btn" data-a="cp:hms">Guardar horas</button><button class="btn ghost" data-a="cp:hmx">Cancelar</button></div>' : '<div class="muted sm">Solo el jefe define las horas.</div>'}</div>`;
}
function restoH() { const c = st(), u = Object.values(c.hm.v || {}).reduce((s, x) => s + (toNum(x) || 0), 0); return Math.max(0, c.hm.horas - u).toLocaleString('es-CL', { maximumFractionDigits: 2 }); }

/* ---------- vista ---------- */
export function vCp(bar) {
  const c = st();
  let h = bar('Control de producción', `Documento ${dmy(c.fecha)} · Horario ${c.h}`, { back: 'panel', backIcon: 'grid', backLabel: 'Ir al Panel de Planta' }) + '<main id="cpmain">';
  h += `<div class="row sp"><span class="sm muted">${quien() ? '' : 'Sin identificar'}</span><button class="btn ghost sm" data-a="cp:gest">${X.ic('lock')} Gestión</button></div>`;
  h += sesBar();
  h += `<div class="tabs">${TABS.map(t => `<button class="chip" data-a="cp:tab" data-v="${t[0]}" aria-pressed="${c.tab === t[0]}">${t[1]}</button>`).join('')}</div>`;
  h += fechaCard();
  if (!c.cargado) h += '<div class="note">Cargando…</div>';
  else if (c.tab === 'hered') h += vHered(); else if (c.tab === 'diario') h += vDiario(); else if (c.tab === 'tot') h += vTot(); else h += vDesv();
  return h + '</main>';
}

/* ---------- acciones ---------- */
const upd = () => { const c = st(); if (c.f) { const e = document.getElementById('cpcalc'); if (e) e.innerHTML = calcHtml(c.f); const a = document.getElementById('cpal'); if (a) a.innerHTML = alHtml(hAlertas(c.f)); const m = document.getElementById('cpmsg'); if (m) m.innerHTML = codInfo(c.f.maq, c.f.cod); } };
const updA = () => { const c = st(), af = c.af; if (!af) return; const a = document.getElementById('cpal'); if (a) a.innerHTML = alHtml(asnAlertas(af)); const m = document.getElementById('cpmsg'); if (m) m.innerHTML = af.maq ? codInfo(af.maq, af.cod) : ''; };
export function cpInput(t) {
  const c = st(), k = t.dataset.cp, v = t.value;
  if (k === 'hcod' && c.f) { c.f.cod = v.trim(); return upd(); }
  if (k === 'hpar' && c.f) { c.f.parcial = v; return upd(); } if (k === 'hcon' && c.f) { c.f.contado = v; return upd(); }
  if (k === 'hasn' && c.f) { c.f.asnP = v; return; } if (k === 'hobs' && c.f) { c.f.obs = v; return; }
  if (k === 'aasn' && c.af) { c.af.asn = v; return updA(); } if (k === 'acod' && c.af) { c.af.cod = v.trim(); return updA(); }
  if (k === 'aobs' && c.af) { c.af.obs = v; return; }
  if (k === 'au' && c.af) { c.af.u = v; return updA(); }
  if (k && k.startsWith('ac_') && c.af) { c.af[k.slice(3)] = v; const tot = P.calcRack(c.af); const e = document.getElementById('cptot'); if (e) e.textContent = tot ? fm(tot, 0) : '—'; if (tot) { c.af.u = String(tot); const u = document.getElementById('cpu'); if (u) u.value = String(tot); updA(); } return; }
  if (k === 'hm' && c.hm) { c.hm.v[t.dataset.c] = v; const e = document.getElementById('hmrest'); if (e) e.textContent = restoH(); return; }
  return desvInput(t);
}
export function cpChange(t) {
  const c = st(), k = t.dataset.cp, v = t.value;
  if (k === 'lu') { c.lu = v; return; }
  if (k === 'hmot' && c.f) { c.f.cond = v; X.paint(); return; }
  if (k === 'hsinp' && c.f) { c.f.sinP = t.checked; X.paint(); return; }
  if (k === 'am' && c.af) { c.af.maq = v; c.af.cod = v ? lastCod(v) : ''; X.paint(); return; }
  if (k === 'fecha') { if (!v || v > hoyDoc().fecha) { X.toast('No se puede elegir una fecha futura'); return X.paint(); } c.fecha = v; c.f = null; c.open = null; c.hm = null; c.cargado = false; c.loaded = ''; suscribir(); X.paint(); return; }
  return desvInput(t, true);
}
async function guardarH() {
  const c = st(), f = c.f, q = quien(); if (!q) return X.toast('Identifícate primero');
  if (!f.cond && !f.cod) return X.toast('Falta el código del producto');
  if (!f.sinP && !f.cond && (isNaN(toNum(f.parcial)) || isNaN(toNum(f.contado)))) return X.toast('Faltan el ASN parcial y la cantidad contada');
  const r = calcH(f);
  if (r.est === 'neg' && !confirm('El rack contado es menor que el ASN parcial. ¿Guardar igual?')) return;
  const doc = clean({ tipo: 'h', fecha: c.fecha, h: c.h, maq: f.maq, cod: f.cod || '', nombre: X.nomDe(f.cod) || '', cond: f.cond || '', sinP: !!f.sinP, parcial: f.sinP ? null : toNum(f.parcial), contado: f.sinP ? null : toNum(f.contado), asnP: f.asnP || '', obs: f.obs || '', alertas: hAlertas(f) || [],
    std: { uh: r.uh || null, peso: r.peso || null, vent: cfg().ventana, crit: cfg().crit, aten: cfg().aten }, calc: { her: r.her, sv: r.sv, pct: r.pct, falta: r.falta, faltaKg: r.faltaKg, est: r.est }, por: q.name, porId: q.id, t: q.t || '', at: X.iso() });
  await X.guardar(X.store().set('produccion', hid(c.fecha, c.h, f.maq), doc)); X.toast('Heredada guardada'); c.open = null; c.f = null; X.paint();
}
function abrirH(m) {
  const c = st(); if (c.open === m) { c.open = null; c.f = null; return X.paint(); }
  const d = hData(m); c.open = m;
  c.f = d ? { maq: m, cod: d.cod || '', cond: d.cond || '', sinP: !!d.sinP, parcial: d.parcial ?? '', contado: d.contado ?? '', asnP: d.asnP || '', obs: d.obs || '' } : { maq: m, cod: lastCod(m) || '', cond: '', sinP: false, parcial: '', contado: '', asnP: '', obs: '' };
  X.paint(); setTimeout(() => { const e = document.getElementById('cphf'); if (e) e.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 60);
}
async function guardarAsn() {
  const c = st(), af = c.af, q = quien(); if (!q) return X.toast('Identifícate primero');
  if (!af.maq) return X.toast('Elige la máquina'); if (!String(af.asn).trim()) return X.toast('Falta el N° de ASN'); if (!af.cod) return X.toast('Falta el código del producto');
  const u = toNum(af.u); if (!(u > 0)) return X.toast('Falta la cantidad de unidades');
  const id = `a_${c.fecha}_${c.h}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const doc = clean({ tipo: 'a', fecha: c.fecha, h: c.h, maq: af.maq, tp: af.tp, asn: String(af.asn).trim(), cod: af.cod, nombre: X.nomDe(af.cod) || '', u, calc: af.calc ? { paq: toNum(af.paq), upq: toNum(af.upq), patas: toNum(af.patas), alt: toNum(af.alt) } : null, obs: af.obs || '', alertas: asnAlertas(af), por: q.name, porId: q.id, t: q.t || '', at: X.iso(), anulado: false });
  await X.guardar(X.store().set('produccion', id, doc)); X.toast('ASN guardado'); const m = af.maq; c.af = nuevoAf(m); c.af.tp = af.tp === 'termino' ? 'rack' : af.tp === 'cierre' ? 'rack' : af.tp; if (af.tp === 'termino') c.af.cod = ''; X.paint();
  setTimeout(() => { const e = document.getElementById('cpan'); if (e) e.focus(); }, 80);
}
export async function cpClick(a, b) {
  const c = st(), v = b.dataset.v, m = b.dataset.m;
  if (a === 'cp:tab') { c.tab = v; c.open = null; c.f = null; c.hm = null; if (v === 'desv') desvEnter(); return X.paint(); }
  if (a === 'cp:h') { c.h = v; c.f = null; c.open = null; c.hm = null; c.af = null; return X.paint(); }
  if (a === 'cp:ahora') { const hd = hoyDoc(); const ch = c.fecha !== hd.fecha; c.fecha = hd.fecha; c.h = hd.h; c.f = null; c.open = null; c.af = null; if (ch) { c.cargado = false; c.loaded = ''; suscribir(); } return X.paint(); }
  if (a === 'cp:lt') { c.lt = v; document.querySelectorAll('[data-a="cp:lt"]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === v))); return; }
  if (a === 'cp:login') {
    const id = (document.getElementById('cpu') || {}).value || c.lu, pin = ((document.getElementById('cpp') || {}).value || '').trim();
    const u = users().find(x => x.id === id); c.err = '';
    if (!u) c.err = 'Elige tu nombre.'; else if (!/^\d{4}$/.test(pin)) c.err = 'La clave son 4 dígitos.'; else if (!c.lt && !(X.S.ses && X.S.ses.t)) c.err = 'Elige tu turno.'; else if ((await hashClave(u.id, pin)) !== u.hash) c.err = 'Clave incorrecta.';
    if (c.err) return X.paint();
    saveCpSes({ id: u.id, name: u.name, rol: u.rol, t: c.lt || (X.S.ses && X.S.ses.t) || '', until: expira(X.now()) }); c.lu = ''; X.toast('Hola, ' + u.name.split(' ')[0]); return X.paint();
  }
  if (a === 'cp:out') { saveCpSes(null); return X.paint(); }
  if (a === 'cp:gest') { X.irGestion('prod'); return; }
  if (a === 'cp:ho') return abrirH(m);
  if (a === 'cp:hx') { c.open = null; c.f = null; return X.paint(); }
  if (a === 'cp:hs') return guardarH();
  if (a === 'cp:hd') { if (!confirm('¿Quitar la heredada de ' + c.f.maq + '?')) return; await X.guardar(X.store().del('produccion', hid(c.fecha, c.h, c.f.maq))); c.open = null; c.f = null; X.toast('Quitada'); return X.paint(); }
  if (a === 'cp:atp') { if (c.af) c.af.tp = v; return X.paint(); }
  if (a === 'cp:ac') { if (c.af) c.af.calc = !c.af.calc; return X.paint(); }
  if (a === 'cp:as') return guardarAsn();
  if (a === 'cp:an' || a === 'cp:ar') {
    const id = b.dataset.id, an = a === 'cp:an'; if (an && !confirm('¿Anular este ASN? Queda guardado pero no suma.')) return;
    const q = quien(); await X.guardar(X.store().update('produccion', id, clean({ anulado: an, anPor: an ? q.name : '', anAt: an ? X.iso() : '' }))); return X.toast(an ? 'ASN anulado' : 'ASN restaurado');
  }
  if (a === 'cp:tt') { c.tot = v; c.hm = null; return X.paint(); }
  if (a === 'cp:jor') { const cur = jornadaMeta(c.h), q = quien(); await X.guardar(X.store().set('produccion', mid(c.fecha, c.h), clean({ ...(metaDe(c.h) || {}), tipo: 'm', fecha: c.fecha, h: c.h, jor: cur === 'E' ? null : 'E', por: q.name, at: X.iso() }))); return X.toast(cur === 'E' ? 'Jornada normal' : 'Jornada especial de 12 h'); }
  if (a === 'cp:hm') { const meta = metaDe(c.h); c.hm = { maq: m, horas: horasDe(c.h), v: { ...((meta && meta.horas && meta.horas[m]) || {}) } }; return X.paint(); }
  if (a === 'cp:hmx') { c.hm = null; return X.paint(); }
  if (a === 'cp:hms') {
    const q = quien(), meta = metaDe(c.h) || {}, horas = { ...(meta.horas || {}) }, mm = c.hm.maq, o = {}; Object.entries(c.hm.v).forEach(([k, x]) => { const n = toNum(x); if (n > 0) o[k] = n; });
    horas[mm] = o; await X.guardar(X.store().set('produccion', mid(c.fecha, c.h), clean({ ...meta, tipo: 'm', fecha: c.fecha, h: c.h, horas, por: q.name, at: X.iso() }))); c.hm = null; X.toast('Horas guardadas'); return X.paint();
  }
  if (a === 'cp:xl') return exportarExcel();
  if (a === 'cp:pdf') return imprimir();
  return desvClick(a, b);
}
export { cpEnter, flushPend };
