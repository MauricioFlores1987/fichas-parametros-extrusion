import { HORARIOS, NAVES, MAQS, pad, ymd, dmy, addDays, horarioAt, docFecha, slotAt, slotStart, prevSlot, esAnormal, toNum, normNum, clave, parecidos, listo, completo, estadoBloque, slug, sha } from './rules.js';
import { abrirAlmacen } from './store.js';
import { TOURS, LESSONS } from './tutor-fichas.js';
import { JORNADAS, HORAS, hebrasDe, CON_ROLLOS, MUESTRA_MAQS, ROLLO_SOLO, largoNom, SEMAFORO0, jornadaDe, parseEstandar, diffEstandar, tipoProd, hrsLabel, stdUnidades, calcHebra, calcMaq, semaforo, fmt, fsgn } from './rend.js';
import { construirLibro } from './xlsx.js';
import { initCtrl } from './cpcore.js';
import { vCp, cpClick, cpInput, cpChange, cpEnter, flushPend } from './ctrl.js';
import { gestHtml, gestClick, gestInput, gestEnter } from './cpdesv.js';
import { MOTIVOS_DEF } from './prod.js';

const VERSION = '1.8.1';
const KPI_URL = 'https://mauricioflores1987.github.io/kpi-extrusion-turno3/';
const COMPUESTOS_DEF = ['HIDRAULICO Virgen', 'San Gris Virgen', 'San Gris 40 PHR Oscuro', 'Colector Virgen', 'San Bco Virgen', 'Conduit Virgen 40 PHR', 'Antiquemante', 'Can Bco (tubo)', 'Can Café (tubo)', 'Manguera c/ Diox', 'Manguera s/ Diox', 'Can Bco (MQ140) F7', 'Can Bco (MQ140) F11', 'Manguera Galactica', 'Manguera Nivel', 'Can Cafe (MQ140)', 'Gris inyección', 'Blanco UV inyección', 'Blanco inyección'];
const RECICLADOS_DEF = ['Sanitario blanco pulverizado', 'Colector pulverizado', 'Pulverizado conduit', 'Gris oscuro pulverizado', 'Sanitario gris oscuro pulverizado'];
const PTIPOS = [['nombre', 'Cambiar el nombre'], ['agregar', 'Agregar un punto nuevo'], ['quitar', 'Quitar: no existe o no funciona'], ['noaplica', 'No aplica en esta máquina'], ['otro', 'Otra observación']];
const ADITIVOS_DEF = ['Cera', 'Estabilizante', 'CPE', 'Pigmento', 'Premix', 'Desecante'];
const C_R = ['Compuesto', 'Reciclado'];
const C_RR = ['Compuesto', 'Reciclado', 'Rechazado'];
const TOLVA2 = [{ n: 'Tolva primaria', m: ['Compuesto'] }, { n: 'Tolva secundaria', m: C_RR, pct: 1 }];
const TOLVAS = { E130: TOLVA2, E170: TOLVA2, E180: TOLVA2,
  E80: [{ n: 'Tolva extrusora', m: C_R }, { n: 'Tolva co-extrusora', m: C_RR }],
  E140: [{ n: 'Tolva extrusora', m: C_R, f: /F7/i }, { n: 'Tolva co-extrusora', m: C_R, f: /F11|caf|blanc/i }],
  E100: [{ n: 'Tolva extrusora', m: C_R }, { n: 'Tolva co-extrusora (pigmento / masterbatch)', m: ['Pigmento'] }],
  E120: [{ n: 'Tolva extrusora', m: C_R }, { n: 'Tolva co-extrusora (pigmento / masterbatch)', m: ['Pigmento'] }],
  E150: [{ n: 'Tolva extrusora', m: C_R }, { n: 'Tolva co-extrusora (pigmento / masterbatch)', m: ['Pigmento'] }] };
const coextOff = f => { const a = f.cat.puntos.find(q => q.t === 'act' && q.dep === 'sec' && /co-?ex/i.test(q.sec)); return !!(a && f.vals[a.k] && f.vals[a.k].v === 'DESACTIVADO'); };
const tolvaOff = (f, i) => i > 0 && !!((f.tolvas[i] && f.tolvas[i].off) || (/co-?extrusora/i.test(tolvasDe(f.maq)[i].n) && coextOff(f)));
const tolvasDe = maq => TOLVAS[maq] || [{ n: 'Materia prima', m: C_R }];
const TIPOS = [['num', 'Número'], ['text', 'Texto'], ['onoff', 'ON / OFF'], ['act', 'Activado / Desactivado'], ['nact', 'Número o Desactivado'], ['auto', 'Automático / 0 / Manual'], ['sel', 'Selector (opciones)'], ['dos', 'Dosificador de aditivo']];
const OPTS = { onoff: ['ON', 'OFF'], act: ['ACTIVADO', 'DESACTIVADO'], auto: ['AUTOMÁTICO', '0', 'MANUAL'] };
const optsDe = p => OPTS[p.t] || (p.t === 'sel' ? (p.opts || []) : []);
const PTIPO_TXT = { nombre: 'Cambiar nombre', agregar: 'Agregar punto', quitar: 'Quitar punto', noaplica: 'No aplica', otro: 'Otra observación' };
const A_ = {
  del: (maq, label, sec) => ({ maq, op: 'del', label, sec, txt: `Eliminar «${label}»` }),
  ren: (maq, label, nuevo) => ({ maq, op: 'ren', label, nuevo, txt: `Renombrar «${label}» → «${nuevo}»` }),
  tipo: (maq, label, t, props = {}, sec) => ({ maq, op: 'tipo', label, sec, t, props, txt: `«${label}» pasa a campo «${(TIPOS.find(x => x[0] === t) || [])[1] || t}»` }),
  dos: (maq, label, nuevo) => ({ maq, op: 'dos', label, nuevo, txt: `«${label}» pasa a «${nuevo}» (tipo de aditivo + valor + RPM/%)` }),
  add: (maq, sec, after, nuevo, props = {}) => ({ maq, op: 'add', sec, after, nuevo, props, txt: after ? `Agregar «${nuevo}» después de «${after}»` : `Agregar «${nuevo}» al inicio de «${sec}»` })
};
const NOMBRE_DOS = 'Dosificador de aditivo';
const I_ = (l, o = {}) => ({ l, ...o });
const CICLOS_E130 = ['1 · Descarga tubos', '2 · Copla lisa', '3 · Presión externa insertos adentro', '4 · Presión externa insertos afuera', '5 · Tampón atrás'];
const CICLOS_E40 = ['1 · Traslado', '2 · Campana lisa', '3 · Presión externa insertos adentro', '4 · Presión externa insertos afuera', '5 · Tampón atrás'];
const AJUSTES = [
  { maq: 'E150', op: 'add', sec: 'Extrusora', after: '% Rendimiento', nuevo: 'Rendimiento (kg/h)', txt: 'Agregar «Rendimiento (kg/h)» después de «% Rendimiento» (se prellena desde el reporte de rendimiento)' },
  { maq: 'E160', op: 'add', sec: 'Extrusora', after: '% Rendimiento', nuevo: 'Rendimiento (kg/h)', txt: 'Agregar «Rendimiento (kg/h)» después de «% Rendimiento» (se prellena desde el reporte de rendimiento)' },
  { maq: 'E170', op: 'add', sec: 'Extrusora', after: '% Rendimiento', nuevo: 'Rendimiento (kg/h)', txt: 'Agregar «Rendimiento (kg/h)» después de «% Rendimiento» (se prellena desde el reporte de rendimiento)' },
  { maq: 'E130', op: 'del', label: 'Back pressure inlet 2 (bar)', txt: 'Eliminar «Back pressure inlet 2 (bar)»' },
  { maq: 'E90', op: 'del', sec: 'Sierra', label: 'Regulador termico horno', txt: 'Eliminar «Regulador termico horno» (en Sierra; se conserva el de Abocardadora)' },
  { maq: 'E140', op: 'del', label: 'Velocidad Carro (metros/min)', txt: 'Eliminar «Velocidad Carro (metros/min)» (duplicado; queda «Vel. Carro de tiro (m/min)»)' },
  { maq: 'E150', op: 'delsec', sec: 'Abocardadora', txt: 'Eliminar la sección completa «Abocardadora» (E150 no tiene abocardadora)' },
  { maq: 'E150', op: 'ren', label: 'Tº Tornillo C-Z6', nuevo: 'T° de adaptación', txt: 'Renombrar «Tº Tornillo C-Z6» → «T° de adaptación»' },
  { maq: 'E30', op: 'ren', label: 'Blowing [s]', nuevo: 'Blowing 1 [s]', txt: 'Renombrar «Blowing [s]» → «Blowing 1 [s]»' },
  { maq: 'E30', op: 'add', sec: 'Abocardadora', after: 'Blowing 1 [s]', nuevo: 'Blowing 2 [s]', txt: 'Agregar «Blowing 2 [s]» justo después de «Blowing 1 [s]»' },
  // ----- 1.3a: dosificador de aditivo unificado
  A_.dos('E30', 'Dosificador de pigmento (rpm)', NOMBRE_DOS), A_.del('E30', 'Dosificador de cera (%)'),
  A_.dos('E40', 'Dosificador de cera (%)', NOMBRE_DOS), A_.dos('E51', 'Dosificador de pigmento (rpm)', NOMBRE_DOS),
  A_.dos('E60', 'Dosificador de pigmento (rpm)', NOMBRE_DOS), A_.dos('E70', 'Dosificador de pigmento (rpm)', NOMBRE_DOS),
  A_.dos('E80', 'Dosificador pigmento (rpm)', NOMBRE_DOS), A_.del('E80', 'Dosificador cera (rpm)'), A_.dos('E80', 'Dosificador real', NOMBRE_DOS),
  A_.dos('E90', 'Dosificador de pigmento (rpm)', NOMBRE_DOS + ' 1'), A_.dos('E90', 'Dosificador de cera (%)', NOMBRE_DOS + ' 2'),
  A_.dos('E100', 'Dosificador de pigmento (rpm)', NOMBRE_DOS), A_.del('E100', 'Dosificador de cera (%)'),
  A_.dos('E110', 'Dosificador de cera (%)', NOMBRE_DOS),
  A_.dos('E130', 'Dosificador de pigmento (rpm)', NOMBRE_DOS + ' 1'), A_.dos('E130', 'Dosificador de cera (RPM)', NOMBRE_DOS + ' 2'),
  A_.dos('E150', 'Dosificador de pigmento (rpm)', NOMBRE_DOS + ' 1'), A_.add('E150', 'Extrusora', 'Dosificador de pigmento (rpm)', NOMBRE_DOS + ' 2', { t: 'dos' }),
  A_.dos('E160', 'Dosificador de pigmento (rpm)', NOMBRE_DOS), A_.dos('E170', 'Dosificador de pigmento (rpm)', NOMBRE_DOS),
  A_.dos('E180', 'Dosificador de cera (%)', NOMBRE_DOS),
  // ----- 1.3.1: correcciones tras la revisión del respaldo del 27-nov
  A_.tipo('E110', 'Dosificador de aditivo', 'dos'), A_.dos('E150', 'Dosificador de aditivo: hopper ratio (%)', NOMBRE_DOS + ' 1'),
  A_.add('E150', 'Extrusora', 'Dosificador de aditivo: hopper ratio (%)', NOMBRE_DOS + ' 2', { t: 'dos' }), A_.dos('E160', 'Dosificador de aditivo (RPM o %)', NOMBRE_DOS),
  { maq: 'E150', op: 'heb', label: 'Vacio Tina', names: ['Vacio Tina A', 'Vacio Tina B'], txt: 'Repetir «Vacio Tina» por tina: A y B' },
  { maq: 'E160', op: 'heb', label: 'Velocidad Cm/ m', names: [1, 2, 3, 4].map(n => 'Velocidad Cm/ m · Lado ' + n), txt: 'Repetir «Velocidad Cm/ m» por hebra (Lado 1 a 4)' },
  { maq: 'E160', op: 'heb', label: 'Vacio Tina BAR', names: [1, 2, 3, 4].map(n => 'Vacio Tina BAR · Lado ' + n), txt: 'Repetir «Vacio Tina BAR» por hebra (Lado 1 a 4)' },
  { maq: '*', op: 'resolver', txt: 'Marcar como resueltas las propuestas ya cubiertas por las versiones 1.3 y 1.3.1', items: [
    ['E130', 'Empostada'], ['E140', 'Brillo 1'], ['E150', 'Tº Cabezal C-Z12'], ['E150', 'Tº Cabezal C-Z13'], ['E150', 'Tº Cabezal C-Z14'], ['E150', 'Vacio Tina'],
    ['E160', 'Velocidad Cm/ m'], ['E160', 'Vacio Tina BAR'], ['E180', 'Fresa'], ['E180', 'Rotor'], ['E180', 'Aspirador'], ['E180', 'Dosificador de cera (%)'], ['E40', 'Dosificador de cera (%)'],
    ['E51', 'Dosificador de pigmento (rpm)'], ['E60', 'Presión caterpillar (bar)'], ['E60', 'Presión deslizamiento (bar)'], ['E70', 'Dosificador de pigmento (rpm)']] },
  // ----- 1.3a: Activado / Desactivado
  A_.tipo('E140', 'Brillo 1', 'nact'), A_.tipo('E60', 'Presión caterpillar (bar)', 'nact'), A_.tipo('E60', 'Presión deslizamiento (bar)', 'nact'),
  ...['E150', 'E160'].flatMap(m => ['C-Z12', 'C-Z13', 'C-Z14'].map(z => A_.tipo(m, 'Tº Cabezal ' + z, 'nact'))),
  A_.add('E80', 'Co-Extrusora', null, 'Co-extrusora', { t: 'act', dep: 'sec' }), A_.add('E100', 'Coextrusora', null, 'Co-extrusora', { t: 'act', dep: 'sec' }),
  A_.add('E120', 'Coextrusora', null, 'Co-extrusora', { t: 'act', dep: 'sec' }), A_.add('E140', 'Co-Extrusor N°2', null, 'Co-extrusora', { t: 'act', dep: 'sec' }),
  // ----- 1.3a: ON/OFF, Automático/0/Manual, selector
  ...['E80', 'E150', 'E170'].flatMap(m => ['Central Hidraul. (start/stop)', 'Central Hidraulica (start/stop)', 'Compresor (start/stop)', 'Ventilador horno (start/stop)'].map(l => A_.tipo(m, l, 'onoff'))),
  A_.tipo('E130', 'Empostada', 'onoff'),
  ...['E110', 'E130', 'E180'].flatMap(m => ['Fresa', 'Rotor', 'Aspirador'].map(l => A_.tipo(m, l, 'auto'))),
  A_.tipo('E80', 'Cantidad orugas (6 o 4)', 'sel', { opts: ['4', '6'] }),
  A_.del('E170', 'Presión externa inserto (dentro / fuera)'),
  { maq: 'E160', op: 'repsec', sec: 'Abocardadora', primero: 'Modo / Mode', txt: 'Reemplazar la sección «Abocardadora» por la pantalla nueva (16 puntos; sin luces «in situ»)',
    nuevos: [['Modo / Mode', 'sel', ['AUTO', 'MANUAL']], ['Tiempo de calentamiento / Heating time · SV (s)'], ['Tiempo de calentamiento / Heating time · PV (s)'], ['Tiempo de enfriamiento / Cooling time · SV (s)'], ['Tiempo de enfriamiento / Cooling time · PV (s)'],
      ['Tiempo de descarga / Unloading time (s)'], ['Intervalo de alimentación / Feeding interval time (s)'], ['Tiempo de empuje / Pushing time (s)'], ['Tiempo de giro / Rotate time (s)'], ['Tiempo de avance / Moving time (s)'], ['Descarga del abocardado / Belling discharge time (s)'],
      ['Retardo 1 / Delay time 1 (s)'], ['Retardo 2 / Delay time 2 (s)'], ['Retardo 3 / Delay time 3 (s)'], ['Retardo 4 / Delay time 4 (s)']] },
  // ----- 1.3.2
  ...['Int. Heat', 'Int. Heat 1 (°C) (S/CALEF. INT)', 'Int. Heat 2 (°C)(S/CALEF.T.CUPLA)', 'T° agua tina 3 (°C)', 'T° agua tina 4 (°C)'].map(l => A_.del('E51', l)),
  { maq: 'E100', op: 'rebuild', sec: 'Sierra', txt: 'Sierra de E100: selector «Sierra utilizada» (SICA o JWELL), puntos SICA actualizados (20) y sierra JWELL nueva (13)', items: [
    I_('Sierra utilizada', { t: 'sel', opts: ['SICA', 'JWELL'], sw: true }),
    ...[['Impulsos rotor lama (1 rev = 100)', 'Pag 1 Impulsos Rotor Lama'], ['Vel. carro (m/min)', 'Pag 1 Vel. carro (m/min)'], ['Retraso cierre morsas (s)', 'Pag 1 Retraso cierre morsas (s)']].map(([l, f2]) => I_('SICA · ' + l, { g: 'SICA', from: l, from2: f2 })),
    I_('SICA · Funcionamiento Rotor (F1)', { g: 'SICA', t: 'auto', from: 'Funcionamiento Rotor (F1)', from2: 'Pag 2 Func. Rotor' }), I_('SICA · Funcionamiento Fresa/Bomba (F2)', { g: 'SICA', t: 'auto', from: 'Funcionamiento Fresa/Bomba (F2)', from2: 'Pag 2 Func. Fresa/Bba' }),
    ...[1, 2, 3].flatMap(n => [I_(`SICA · Longitud ${n} · Estado (F${n})`, { g: 'SICA', t: 'act', from: `Longitud ${n} · Estado (F${n})` }), I_(`SICA · Longitud ${n} · Valor (mm)`, { g: 'SICA', noanom: true, from: `Longitud ${n} · Valor (mm)` })]),
    ...['Vel. Max. Carro (m/min)', 'Vel. Man. Carro (m/min)', 'Vel. Max. Sincronización (m/min)', 'Vel. Retorno (m/min)', 'Vel. Desaceleración (m/min)', 'Desarr. Encoder Maestr (imp/min)'].map(l => I_('SICA · ' + l, { g: 'SICA', from: l })),
    I_('SICA · Tipo Sincronización (F2)', { g: 'SICA', t: 'text', from: 'Tipo Sincronización (F2)', from2: 'Tipo Sincronización' }), I_('SICA · Control Par (F3)', { g: 'SICA', t: 'act', from: 'Control Par (F3)', from2: 'Control Par' }),
    I_('SICA · Reg. Presión Mordazas Bloca Tubo', { g: 'SICA', from: 'Reg. Presión Mordazas Bloca Tubo' }),
    ...['Longitud de tubo / Pipe length · SV (mm)', 'Longitud de empuje / Push length · SV (mm)', 'Tiempo de corte / Cutting time (s)', 'Circunferencia rueda encoder / Encoder wheel circumference (mm)', 'Pulsos encoder / Encoder pulses (p)', 'Tiempo de recarga / Refill time (s)', 'Coeficiente avance carro / Car walking coefficient',
      'Retardo de avance / Delay walking (ms)', 'Liberación de presión / Press release (s)', 'Retorno a alta velocidad / Return to high speed (Hz)', 'Retorno a baja velocidad / Return low speed (Hz)', 'Retardo de retorno 1 / Delay return 1 (s)', 'Retardo de retorno 2 / Delay return 2 (s)'].map(l => I_('JWELL · ' + l, { g: 'JWELL', ...(/Longitud/.test(l) ? { noanom: true } : {}) }))] },
  { maq: 'E40', op: 'rebuild', sec: 'Abocardadora', txt: 'Abocardadora E40: reemplazar por la pantalla de operación automática (14 puntos) y conservar Resistencia horno y Amperajes 1 a 3 (18 en total)', items: [
    I_('Ciclo seleccionado (SEL. CICLO)', { t: 'sel', opts: CICLOS_E40 }), I_('Temperatura horno · SP (°C)', { from: 'Regulador térmico horno (C)' }), I_('Temperatura horno · real (°C)'),
    I_('Resistencia horno'), I_('Amperaje 1 (A)'), I_('Amperaje 2 (A)'), I_('Amperaje 3 (A)'),
    I_('Retardo partida oruga (s)', { from: 'Tiempo arrastre (s) retardo partida oruga' }), I_('Retardo detención oruga (ms)'), I_('Tiempo alternancia giro tubo (s)', { from: 'TMR - Rotación tubos (s)' }),
    I_('Tiempo calentamiento horno (s)', { from: 'TMR - tiempo calentamiento horno' }), I_('Tiempo abocardado (s)', { from: 'TMR - Abocardado (s)' }), I_('Tiempo presión exterior (s)', { from: 'DB 0 - Tiempo presion ext.' }),
    I_('Cota abocardado carro (mm)', { from: 'DB 1 - Cota carro abocardado' }), I_('Retardo salida carro (s)'),
    I_('Central hidráulica', { t: 'onoff' }), I_('Compresor', { t: 'onoff' }), I_('Seguro molde', { t: 'sel', opts: ['HABILITADO', 'DESHABILITADO'] })] },
  // ----- 1.3.3
  { maq: 'E130', op: 'rebuild', sec: 'Abocardadora', txt: 'Abocardadora E130: ajustar a la pantalla y al tablero (23 puntos) y eliminar lo que no aparece', items: [
    I_('Modo (AUT-0-MAN)', { t: 'auto' }), I_('Ciclo seleccionado', { from: 'Ciclo', t: 'sel', opts: CICLOS_E130 }),
    I_('Retardo partida oruga (s)', { from: 'Tiempo de retraso arrastre (s)' }), I_('Retardo detención oruga (×10 ms)'), I_('Emergencia arrastre (s)', { from: 'Tiempo de emerg. arrastre (s)' }),
    I_('Calentamiento horno (s)', { from: 'Tiempo de calentamiento (s)' }), I_('Rotación tubo (s)', { from: 'Tiempo rotación tubo (s)' }), I_('Tiempo abocardado (s)', { from: 'Tiempo de abocardadora (s)' }),
    I_('Tampón atrás (s)', { from: 'Tiempo reentrada tampón (s)' }), I_('Partida presión exterior (s)', { from: 'Tiempo start P.E. (s)' }), I_('Parada presión exterior (s)', { from: 'Tiempo stop P.E. (s)' }), I_('Cota carro (mm)'),
    I_('Termorregulador horno · SP (°C)', { from: 'Termoregulador horno (°C)' }), I_('Termorregulador horno · real (°C)'), I_('Resistencia horno (0-1)', { t: 'onoff' }),
    I_('Amperaje 1 (A)'), I_('Amperaje 2 (A)'), I_('Amperaje 3 (A)'),
    I_('Central hidráulica (start/stop)', { from: 'Central hidraulica', t: 'onoff' }), I_('Compresor (start/stop)', { t: 'onoff' }), I_('Ventilador horno (start/stop)', { from: 'Ventilador horno', t: 'onoff' }),
    I_('Ventilador enfriamiento (Auto-0-Man)', { from: 'Ventilador enfriamiento', t: 'auto' }), I_('Presión exterior (0-1)', { from: 'Presión exterior', t: 'onoff' })] },
  { maq: 'E80', op: 'rebuild', sec: 'Abocardadora', txt: 'Abocardadora E80: reemplazar por la pantalla de operación automática y los amperímetros (17 puntos); tiempos nuevos en segundos', items: [
    I_('Selección insertos', { from: 'Pres.externa inserto', t: 'sel', opts: ['ADENTRO', 'AFUERA'] }), I_('Temperatura horno · SP (°C)', { from: 'Termoregulador horno (°C)' }), I_('Temperatura horno · real (°C)'),
    I_('Retardo partida oruga (s)'), I_('Retardo detención oruga (ms)'), I_('Tiempo alternancia giro tubo (s)'), I_('Tiempo calentamiento horno (s)'), I_('Tiempo abocardado (s)'),
    I_('Tiempo presión exterior (s)', { from: 'T.Presion Externa (PE) (seg)' }), I_('Tiempo adicional soplo (s)'), I_('Retardo salida carro (s)'),
    I_('Central hidráulica (start/stop)', { from: 'Central Hidraul. (start/stop)' }), I_('Compresor (start/stop)'), I_('Ventilador horno (start/stop)'),
    I_('Calefacción L1 (A)', { from: 'Resistencia 1 horno (A)' }), I_('Calefacción L2 (A)', { from: 'Resistencia 2 horno (A)' }), I_('Calefacción L3 (A)', { from: 'Resistencia 3 horno (A)' })] },
  { maq: 'E170', op: 'rebuild', sec: 'Abocardadora', txt: 'Abocardadora E170: reemplazar por las 7 ventanas de la pantalla (36 puntos); sin amperímetros', items: [
    I_('V1 · Programa cargado', { t: 'text' }),
    ...[1, 2, 3, 4].map(n => I_(`V2 · Oruga ${n} (ON/OFF)`, { t: 'onoff' })), I_('V2 · Ciclo (ON = con campana · OFF = solo traslado)', { t: 'onoff' }),
    ...[1, 2, 3, 4].map(n => I_(`V3 · Corte hebra ${n} · estado`, { t: 'onoff' })), ...[1, 2, 3, 4].map(n => I_(`V3 · Corte hebra ${n} · valor (N)`)),
    I_('V4 · Tubos · estado', { t: 'onoff' }), I_('V4 · Tubos · cantidad (N)'),
    ...[1, 2, 3, 4].map(n => I_(`V6 · Oruga hebra ${n} · bajada (s)`)), ...[1, 2, 3, 4].map(n => I_(`V6 · Oruga hebra ${n} · subida (s)`)),
    I_('V7 · Ventilación (ON/OFF)', { t: 'onoff' }), I_('V7 · Horno (ON/OFF)', { t: 'onoff' }), I_('V7 · Giro tubo · tiempo 1 (s)'), I_('V7 · Giro tubo · tiempo 2 (s)'), I_('V7 · Tiempo horno (s)'),
    I_('V8 · Función (ON/OFF)', { t: 'onoff' }), I_('V8 · Valor 1 (N)'), I_('V8 · Valor 2 (N)'), I_('V8 · Cota 1 (mm)'), I_('V8 · Cota 2 (mm)'), I_('V8 · Temperatura horno · SP (°C)'), I_('V8 · Temperatura horno · real (°C)')] },
  { maq: '*', op: 'resolver', txt: 'Marcar como resueltas las propuestas cubiertas por la 1.3.2', items: [['E100', 'Reg. Presión Mordazas Bloca Tubo'], ['E40', 'Dosificador de aditivo']] },
  // ----- 1.3.4
  A_.add('E120', 'Extrusora', null, 'Dosificador de aditivo', { t: 'dos' }),
  ...MAQS.map(m => ({ maq: m, op: 'first', sec: 'Extrusora', txt: `«Dosificador de aditivo» pasa a los primeros puntos de «Extrusora»` })),
  { maq: 'E80', op: 'first', sec: 'Co-Extrusora', txt: '«Dosificador de aditivo» pasa a los primeros puntos de «Co-Extrusora»' },
  A_.ren('E180', 'Motor load (%)', 'Amperaje extrusora'),
  { maq: 'E90', op: 'move', label: 'PAGINA 4: Impulsos corte', to: 'Sierra', txt: '«PAGINA 4: Impulsos corte» pasa a la sección «Sierra»' },
  A_.add('E30', 'Abocardadora', 'Recorrido macho (mm)', 'Jogger 2'),
  A_.add('E30', 'Abocardadora', 'Recorrido macho (mm)', 'Jogger 1'),
  A_.del('E30', 'Recorrido macho (mm)', 'Abocardadora'),
  // ----- 1.7.3
  A_.ren('E170', 'Torque', 'Torque (%)'), A_.add('E170', 'Extrusora', 'Torque', 'Amperaje (%)'),
  A_.ren('E170', 'Contra Presión', 'Presión de masa (MPa)'),
  A_.ren('E170', 'RPM Aliment nd1', 'Feed · tolva primaria (rpm)'), A_.add('E170', 'Extrusora', 'RPM Aliment nd1', 'Feed2 · tolva secundaria (rpm)'),
  A_.add('E170', 'Extrusora', 'Tº Tornillo B4', 'Tº Adaptador (EA)'),
  ...Array.from({ length: 14 }, (_, i) => A_.ren('E170', `Tº Cabezal C-Z${i + 1}`, `Tº Cabezal M${i + 1}`)),
  A_.add('E170', 'Extrusora', 'Vacio Extrusora BAR', 'Bomba de vacío (ON/OFF)', { t: 'onoff' }),
  A_.add('E170', 'Extrusora', 'Rendimiento (kg/h)', 'Peso por metro (kg/m)'),
  A_.del('E170', 'Velocidad Cm/ m', 'Extrusora'),
  { maq: 'E170', op: 'heb', label: 'Vacio Tina BAR', names: ['Vacío lado 1 (bar)', 'Vacío lado 2 (bar)', 'Vacío lado 3 (bar)', 'Vacío lado 4 (bar)'], props: { vac: true, ayuda: 'El reloj marca MPa: multiplica por 10. Ej.: −0,05 MPa = −0,5 bar' }, txt: '«Vacio Tina BAR» pasa a 4 puntos «Vacío lado 1 … lado 4 (bar)» (valor negativo, de 0 a −1)' },
  A_.ren('E170', 'Tº Agua tina 1', 'Tº Agua tina (°C)'), A_.del('E170', 'Tº Agua tina 2', 'Tina'),
  { maq: 'E170', op: 'rebuild', sec: 'Sierra', txt: 'Sierra: 28 puntos del controlador (Length Set, Press, Feed, Delay release, Push, Push length, Unloading × 4 lados)',
    items: ['Length Set (mm)', 'Press time (s)', 'Feed time (s)', 'Delay release (s)', 'Push time (s)', 'Push length (mm)', 'Unloading time (s)'].flatMap(n => [1, 2, 3, 4].map(i => I_(`${n} · ${i}#`))) },
  { maq: 'E170', op: 'newsec', sec: 'Carro de tiro', after: 'Tina', txt: 'Nueva sección «Carro de tiro» (velocidad de 4 orugas, presión de cada oruga y presión total)',
    items: [1, 2, 3, 4].map(i => I_(`Hauler ${i} · velocidad (m/min)`)).concat([1, 2, 3, 4].map(i => I_(`Presión oruga ${i}# (kPa)`)), [I_('Presión total (kPa)')]) },
  // abocardadora E90
  { maq: 'E90', op: 'rebuild', sec: 'Abocardadora', txt: 'Abocardadora E90: puntos según la pantalla y el panel (ciclo desplegable, tiempos, cotas, horno)', items: [
    I_('Ciclo seleccionado', { from: 'PAGINA 3: Ciclo', t: 'sel', opts: CICLOS_E130, dd: true }),
    I_('Retardo partida oruga (s)', { from: 'PAG.2: Tiempo start arrastre (s)' }), I_('Emergencia arrastre (s)', { from: 'PAG.2: Tiempo emerg. arrastre (s)' }), I_('Cota arrastre (mm)', { from: 'PAGINA 3: Cota arrastre' }),
    I_('Calentamiento horno (s)', { from: 'PAG.2:Tiempo de calentamiento (s)' }), I_('Rotación tubo (s)', { from: 'PAG.2: Tiempo rotación tubos (s)' }), I_('Tiempo abocardado (s)', { from: 'PAG.2: Tiempo de moldeado (s)' }), I_('Tampón atrás (s)', { from: 'PAG.2: Tiempo tampón atrás (s)' }),
    I_('Partida presión exterior (s)', { from: 'PAG.3: Tiempo start P.E(s)' }), I_('Botón ON junto a Partida presión exterior', { t: 'onoff' }), I_('Parada presión exterior (s)', { from: 'PAGINA 3: Tiempo stop P.E. (s)' }),
    I_('Salida segmentos (s)', { from: 'PAGINA 3: Salida segmentos' }), I_('Refrigeración tampón (s)', { from: 'PAGINA 3: Refrigeración tampón' }), I_('Cota carro (mm)', { from: 'PAGINA 3: Cota carro' }), I_('Botón ON junto a Cota carro', { t: 'onoff' }),
    I_('Central hidráulica (ON/OFF)', { from: 'Centralita hidráulica', t: 'onoff' }), I_('Compresor (ON/OFF)', { from: 'Compresor', t: 'onoff' }), I_('Ventilador horno (ON/OFF)', { from: 'Ventilador horno', t: 'onoff' }), I_('Horno (selector OFF-ON)', { t: 'onoff' }), I_('Ciclo (selector MAN-0-AUT)', { t: 'auto' }),
    I_('Temperatura horno · SP (°C)', { from: 'Regulador térmico horno (°C)' }), I_('Temperatura horno · real (°C)'), I_('Amperaje horno L1 (A)'), I_('Amperaje horno L2 (A)'), I_('Amperaje horno L3 (A)')] },
  // abocardadora E30
  { maq: 'E30', op: 'rebuild', sec: 'Abocardadora', txt: 'Abocardadora E30: pantallas F1 (ciclo, horno), F2 (29 tiempos) y F3 (cotas del jogger)', items: [
    I_('F1 · Ciclo seleccionado', { t: 'sel', opts: ['1 · Descarga de tubos', '2 · Abocardan 2 tubos', '3 · Abocardan 3 tubos'], dd: true }), I_('F1 · Resistencias (OFF/ON)', { t: 'onoff' }), I_('F1 · Modo (Manual-0-Auto)', { t: 'auto' }), I_('F1 · T° horno (°C)', { from: 'T° horno Arriba[°C]' }),
    I_('F2 · Calentamiento (s)', { from: 'Heat time [s]' }), I_('F2 · Abocardado (s)'), I_('F2 · Soplo 1 (s)', { from: 'Blowing 1 [s]' }), I_('F2 · Soplo 2 (s)', { from: 'Blowing 2 [s]' }), I_('F2 · Stop enfriamiento (s)', { from: 'Cool fan [s]' }),
    ...['Puesta a cero arrastre', 'Retraso start arrastre', 'Retraso stop arrastre', 'Retraso subida arrastre'].flatMap(n => [1, 2].map(i => I_(`F2 · ${n} ${i} (s)`))),
    ...[1, 2].map(i => I_(`F2 · Retraso presión tubo línea ${i} (s)`)), I_('F2 · Timeout desplazamiento posicionador (s)'),
    ...['Retraso subida cargador', 'Retraso bajada cargador'].flatMap(n => [1, 2].map(i => I_(`F2 · ${n} ${i} (s)`))),
    I_('F2 · Retraso bajada stop intermedio (s)'), I_('F2 · Retraso subida stop intermedio (s)'), I_('F2 · Retraso desplazamiento tubo completo (s)'),
    ...[1, 2].map(i => I_(`F2 · Retraso subida soporte ${i} (s)`)), I_('F2 · Retraso carro atrás (s)'), I_('F2 · Retraso bajada rotación tubos (s)'), I_('F2 · Retraso movimiento jogger (s)'), I_('F2 · Retraso avance horno (s)'),
    I_('F3 · Cota 1 Jogger (mm)', { from: 'Jogger 1' }), I_('F3 · Cota 2 Jogger (mm)', { from: 'Jogger 2' })] },
  // abocardadora E70 (según panel e instructivo de la máquina)
  { maq: 'E70', op: 'rebuild', sec: 'Abocardadora', txt: 'Abocardadora E70: nombres del instructivo, botones de estado y sin recorridos ni bisel', items: [
    I_('Ventilador horno (ON/OFF)', { from: 'Ventilador horno', t: 'onoff' }), I_('Resistencia horno (°C)', { from: 'Resistencia horno' }), I_('Regulador térmico (°C)'),
    I_('Arrastre (subida/bajada)', { from: 'Arrastre', t: 'sel', opts: ['Subida', 'Bajada'] }), I_('Horno (atrás/adelante)', { from: 'Horno', t: 'sel', opts: ['Atrás', 'Adelante'] }), I_('Mordaza bloca-tubo (abre/cierra)', { from: 'Mordaz bloca-tubo', t: 'sel', opts: ['Abre', 'Cierra'] }),
    I_('Tampón (adelante/atrás)', { t: 'sel', opts: ['Adelante', 'Atrás'] }), I_('Carro de abocardado (adelante/atrás)', { t: 'sel', opts: ['Adelante', 'Atrás'] }), I_('Ciclo (selector MAN-0-AUT)', { t: 'auto' }),
    I_('Str. Haul-off: tiempo carro tirador (s)', { from: 'Ti.arrastre (Str. Haul-off) (s)' }), I_('Stp. Haul-off: tiempo parada carro tirador (s)'), I_('Oven: tiempo de calentamiento del tubo (s)', { from: 'Ti.calentamiento (Oven) (s)' }),
    I_('Forming: tiempo de formación de campana (s)', { from: 'Ti.abocardado (forming) (s)', ayuda: 'Debe ser menor que el tiempo de calentamiento (según el instructivo de la máquina).' }),
    I_('Carriage quote: distancia recorrido carro abocardador', { from: 'Dist. Reco. tubo (carriage quote)' }), I_('Cycles: con campana (Sí/No)', { from: 'Ciclos', t: 'sel', opts: ['Sí', 'No'], ayuda: '1 = con campana, 0 = sin campana.' })] },
  // ciclo desplegable en las demás
  A_.tipo('E40', 'Ciclo seleccionado (SEL. CICLO)', 'sel', { dd: true }), A_.tipo('E130', 'Ciclo seleccionado', 'sel', { dd: true }),
  // propuestas
  A_.ren('E120', 'Temp. tornillo T5 (°C)', 'Adaptación (°C)'), A_.ren('E120', 'Temp. cabezal TA (°C)', 'Cambio filtro (°C)'), A_.ren('E120', 'T° cabezal zona A (°C)', 'Tz3 cabezal (°C)'),
  A_.del('E120', 'Amperaje (A)', 'Coextrusora'), A_.del('E120', 'T° cabezal zona B (°C)', 'Coextrusora'), A_.del('E120', 'T° cabezal zona C (°C)', 'Coextrusora'),
  ...['Adelantamiento Carro', 'Iluminacion Interior', 'Rotacion Manual Fresa', 'Rotacion Rotor', 'Mando Aspiracion Manual'].map(l => A_.tipo('E40', l, 'auto', {}, 'Sierra')), A_.tipo('E40', 'Resistencia horno', 'onoff', {}, 'Abocardadora'),
  A_.del('E180', 'oil temperature (°C)'),
  { maq: '*', op: 'resolver', txt: 'Cerrar propuestas: E140 vacío tornillo (se gestiona con Mantención) y E70 vacío extrusora (duplicado ya corregido)', items: [['E140', 'Vacío Tornillo (%)'], ['E70', 'Vacío Extrusora (Bar).']], por: 'Cerrada por el jefe (gestión directa con Mantención / duplicado ya corregido)' },
  { maq: '*', op: 'resolver', txt: 'Cerrar propuestas de E40 ya aplicadas (manual · automático · 0 y ON/OFF)', items: [['E40', 'Adelantamiento Carro'], ['E40', 'Iluminacion Interior'], ['E40', 'Rotacion Manual Fresa'], ['E40', 'Rotacion Rotor'], ['E40', 'Mando Aspiracion Manual'], ['E40', 'Resistencia horno']] },
  ...['E30', 'E40', 'E51', 'E60', 'E70', 'E80', 'E90', 'E100', 'E110', 'E120', 'E130', 'E160', 'E170', 'E180'].map(m => ({ maq: m, op: 'vac', txt: 'Vacíos en bar: se escriben en negativo (de 0 a −1) con ayuda para corregir' })),
];
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18.5v.01"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>', back: '<path d="M15 5l-7 7 7 7"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', clip: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/>',
  dl: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/><path d="M4 17h2M18 17h2"/>', plus: '<path d="M12 5v14M5 12h14"/>', box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>', chev: '<path d="M9 6l6 6-6 6"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10M10 20v-6h4v6"/>', inbox: '<path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l1 3h6l1-3h5"/>', calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'
};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

/* ---------- estado ---------- */
let store, CAT0, PROD, CFG = null;
const CATS = {}; const HIST = {}; let OPS = null, OPS_AT = 0;
const S = { view: 'boot', ses: null, jefe: null, form: null, cons: { m: 'E30', q: '', cod: '', t: 'todos', res: [], regs: null, busy: false },
  regs: [], just: [], unsub: [], jtab: 'cump', jgrp: 'fichas', jf: { fecha: '', maq: 'E30', desde: '', hasta: '' }, jdata: null, ident: { name: '', t: '', h: '', code: '', ack: false }, toast: '', modal: null, busy: false, setupErr: '' };
const T0 = (() => { const p = new URLSearchParams(location.search).get('t'); return p ? { base: new Date(p).getTime(), start: Date.now() } : null; })();
const now = () => T0 ? new Date(T0.base + Date.now() - T0.start) : new Date();
const iso = () => now().toISOString();
const store_ = { toastT: 0 };
function toast(t) { S.toast = t; clearTimeout(store_.toastT); store_.toastT = setTimeout(() => { S.toast = ''; paintToast(); }, 3200); paintToast(); }
function paintToast() { const el = $('#toast'); if (!el) return; el.textContent = S.toast; el.hidden = !S.toast; }
const guardar = (p) => Promise.race([p.then(() => 'ok'), new Promise(r => setTimeout(() => r('pend'), 3500))]);
const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };

/* ---------- datos ---------- */
async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error('No se pudo leer ' + u); return r.json(); }
async function getCatalogo(maq) {
  if (CATS[maq]) return CATS[maq];
  const d = await store.get('catalogo', maq);
  CATS[maq] = d && d.puntos ? d : { puntos: JSON.parse(JSON.stringify(CAT0[maq].puntos)), rev: 0, upd: null, base: true };
  return CATS[maq];
}
async function loadOps(force) {
  if (OPS && !force && Date.now() - OPS_AT < 120000) return OPS;
  OPS = await store.list('operadores'); OPS_AT = Date.now(); return OPS;
}
const opMap = () => { const m = {}; (OPS || []).forEach(o => { if (o.alias) m[o.name] = o.alias; }); return m; };
const opName = n => opMap()[n] || n;
const matShow = n => (CFG && CFG.matAlias && CFG.matAlias[n]) || n;
const MAT = { Compuesto: ['compuestos', []], Reciclado: ['reciclados', RECICLADOS_DEF], Aditivo: ['aditivos', ADITIVOS_DEF], Pigmento: ['pigmentos', []], Rechazado: ['rechazados', []] };
const matKey = t => MAT[t][0];
const matList = t => (CFG && CFG[matKey(t)]) || MAT[t][1];
async function cfgUpdate(patch) { Object.assign(CFG, patch); await store.update('config', 'main', patch); }
// Devuelve el nombre oficial del material; si es nuevo lo agrega a la lista (avisa si se parece a otro).
async function asegurarMaterial(tipo, val) {
  val = String(val || '').trim().replace(/\s+/g, ' '); if (!val) return val;
  if (CFG.matAlias && CFG.matAlias[val]) return CFG.matAlias[val];
  const lista = matList(tipo), ex = lista.find(x => clave(x) === clave(val)); if (ex) return ex;
  const sim = lista.find(x => parecidos(x, val));
  if (sim && confirm(`¿«${val}» es el mismo que «${sim}»?\n\nAceptar = sí, es el mismo (usar «${sim}»)\nCancelar = no, es otro distinto (se crea nuevo)`)) return sim;
  try { const c = await store.get('config', 'main'), cur = (c && c[matKey(tipo)]) || lista; await cfgUpdate({ [matKey(tipo)]: cur.some(x => clave(x) === clave(val)) ? cur : [...cur, val] }); } catch (e) { console.error(e); }
  return val;
}
async function histFor(maq) {
  const c = HIST[maq]; if (c && Date.now() - c.at < 600000) return c.m;
  const from = addDays(ymd(now()), -45), regs = await store.query('registros', [['__id', '>=', `${maq}_${from}`], ['__id', '<=', `${maq}_9999`]]);
  const m = {}; regs.forEach(r => (r.puntos || []).forEach(p => { const x = toNum(p.v); if (!p.na && !isNaN(x)) (m[p.k] = m[p.k] || []).push(x); }));
  HIST[maq] = { at: Date.now(), m }; return m;
}
const mNum = m => m.slice(1);
const turnoCol = { 1: 'var(--t1)', 2: 'var(--t2)', 3: 'var(--t3)' };

/* ---------- sesión del operador ---------- */
function loadSes() { try { const s = JSON.parse(localStorage.getItem('fichas_ses')); if (s && Date.now() - s.at < 10 * 3600 * 1000) return s; } catch (e) { } return null; }
function saveSes(s) { try { localStorage.setItem('fichas_ses', JSON.stringify(s)); } catch (e) { } }
const plantaOk = () => { try { return CFG && localStorage.getItem('fichas_planta') === CFG.plantaHash; } catch (e) { return false; } };

/* ---------- piezas de pantalla ---------- */
function bar(title, sub, opts = {}) {
  return `<header class="bar">${opts.back ? `<button class="ibtn" data-a="${opts.back}" aria-label="${opts.backLabel || 'Volver'}">${ic(opts.backIcon || 'back')}</button>` : ''}<span class="brand-mark"><img class="brand-logo" src="logo.jpg" alt="Logo de la empresa" onerror="this.parentNode.style.display='none'"></span><h1><span class="t1">Planta Extrusión</span>${esc(title)}${sub ? `<span class="t3">${esc(sub)}</span>` : ''}</h1>
  <button class="ibtn" data-a="theme" aria-label="Cambiar entre modo claro y oscuro">${ic(isDark() ? 'sun' : 'moon')}</button></header>`;
}
const pill = (k, t, i) => `<span class="pill ${k}">${i ? ic(i) : ''}${esc(t)}</span>`;
function navHtml() {
  const t = [['hoy', 'Hoy', 'clip'], ['rhoy', 'Rendimiento', 'gauge'], ['cp', 'Producción', 'box'], ['cons', 'Consultar', 'search'], ['jefe', 'Jefe', 'lock']];
  return t.map(x => `<button data-a="go" data-v="${x[0]}" ${S.view === x[0] || (S.view === 'reg' && x[0] === 'hoy') || (S.view === 'rreg' && x[0] === 'rhoy') ? 'aria-current="page"' : ''}>${ic(x[2])}${x[1]}</button>`).join('');
}
const banners = () => (store && store.mode === 'demo' ? `<div class="ban-demo">MODO DEMO · los datos quedan solo en este celular${store.error ? ' · ' + esc(store.error) : ''}</div>` : '') + (navigator.onLine ? '' : '<div class="ban-off">Sin señal · lo que guardes se enviará cuando vuelva</div>');

/* ---------- vistas ---------- */
function vBoot() { return bar('Fichas de Parámetros', 'Cargando…') + '<main><div class="card"><div class="muted">Cargando…</div></div></main>'; }
function vNoCfg() { return bar('Fichas de Parámetros', 'Falta configurar') + '<main><div class="card"><h2>Aún no está configurada</h2><div class="muted sm" style="margin-top:6px">Avisa al jefe de planta para que haga la configuración inicial.</div></div></main>'; }
function vSetup() {
  return bar('Configuración inicial', 'Solo jefes') + `<main><div class="card"><h2>Crear PIN y código de planta</h2><div class="muted sm">El PIN lo comparten los tres jefes. El código de planta se lo entregas a los operadores; lo piden una sola vez por celular.</div>
  <label class="f2" for="sp1">PIN de jefes (4 a 8 dígitos)</label><input class="in" id="sp1" inputmode="numeric" type="password" autocomplete="off">
  <label class="f2" for="sp2">Repite el PIN</label><input class="in" id="sp2" inputmode="numeric" type="password" autocomplete="off">
  <label class="f2" for="sc">Código de planta (para operadores)</label><input class="in" id="sc" autocomplete="off"></div>
  ${S.setupErr ? `<div class="err">${esc(S.setupErr)}</div>` : ''}<button class="btn full" data-a="setupGo">Guardar configuración</button></main>`;
}
function warnHtml() {
  const I = S.ident, sug = horarioAt(now());
  if (!I.h || I.h === sug || I.ack) return '';
  return `<div class="winl" style="margin-top:10px">Elegiste horario <b>${I.h}</b>, pero por la hora de este celular (${pad(now().getHours())}:${pad(now().getMinutes())}) correspondería <b>${sug}</b>. ¿Es correcto?<div class="row"><button class="btn sm" data-a="idack">Sí, es correcto</button><button class="btn ghost sm" data-a="idh" data-v="">Cambiar horario</button></div></div>`;
}
const identOk = () => S.ident.name.trim() && S.ident.t && S.ident.h;
function vIdent() {
  const I = S.ident, names = (OPS || []).filter(o => !o.alias).map(o => o.name);
  return `<header class="cover"><span class="brand-mark"><img class="brand-logo" src="logo.jpg" alt="Logo de la empresa" onerror="this.parentNode.style.display='none'"></span><div class="k">Planta Extrusión</div><h1>Fichas de Parámetros</h1><p>Registro de parámetros de proceso por máquina</p><div class="row" style="justify-content:center;margin-top:12px"><button class="btn ghost sm" style="color:#fff;border-color:rgba(255,255,255,.5)" data-a="panel">${ic('grid')} Panel de Planta</button><button class="btn ghost sm" style="color:#fff;border-color:rgba(255,255,255,.5)" data-a="theme">${ic(isDark() ? 'sun' : 'moon')}</button></div></header><main><div><h2>¿Quién registra hoy?</h2><div class="muted sm">Se pide una vez al empezar tu turno de trabajo y vale para todas las máquinas que registres.</div></div>
  <div class="card"><label class="f2" style="margin-top:0" for="idn">Tu nombre</label><input class="in" id="idn" list="ops" autocomplete="off" placeholder="Escribe o elige" value="${esc(I.name)}"><datalist id="ops">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
  <div class="muted sm" style="margin-top:4px">Si tu nombre no aparece, escríbelo: queda agregado a la lista.</div>
  ${plantaOk() ? '' : `<label class="f2" for="idc">Código de planta</label><input class="in" id="idc" autocomplete="off" placeholder="Solo la primera vez en este celular" value="${esc(I.code)}">`}
  <label class="f2">Turno${TQ('l-turno', 'Ayuda: turno y horario')}</label><div class="seg" role="group" aria-label="Turno">${['1', '2', '3'].map(t => `<button data-a="idt" data-v="${t}" aria-pressed="${I.t === t}"><span class="dot" style="background:${turnoCol[t]}"></span>Turno ${t}</button>`).join('')}</div>
  <label class="f2">Horario</label><div class="seg" role="group" aria-label="Horario">${Object.entries(HORARIOS).map(([k, v]) => `<button data-a="idh" data-v="${k}" aria-pressed="${I.h === k}" style="font-size:12px">${v}</button>`).join('')}</div>${warnHtml()}</div>
  ${S.setupErr ? `<div class="err">${esc(S.setupErr)}</div>` : ''}<button class="btn full" id="idgo" data-a="idgo" ${identOk() ? '' : 'disabled style="opacity:.5"'}>Continuar</button></main>`;
}

function bloque() { return S.ses && S.ses.h ? rBloque() : { cur: slotAt(now()), prev: prevSlot(now()) }; }
function estM(m, slot) {
  const rs = S.regs.filter(r => r.maq === m && r.fecha === slot.fecha && r.horario === slot.h);
  const j = S.just.find(x => x.id === `${slot.fecha}_${m}_${slot.h}`);
  return estadoBloque(rs, j);
}
const enInst = m => (CFG.inst || []).includes(m);
function vHoy() {
  const { cur, prev } = bloque(), maqs = MAQS.filter(m => !enInst(m));
  const bad = s => s.s === 'pend' || s.s === 'part';
  const pendCur = maqs.filter(m => bad(estM(m, cur))).length, pendPrev = maqs.filter(m => bad(estM(m, prev))).length;
  const done = maqs.length - pendCur, pct = Math.round(done / maqs.length * 100);
  const ban = pendPrev ? `<div class="banner bad" role="alert">${ic('alert')}<div><b>No registrado: ${pendPrev} máquina${pendPrev > 1 ? 's' : ''}</b>Comenzó el turno siguiente con pendientes del horario ${prev.h}. El jefe debe justificarlas.</div></div>`
    : pendCur ? `<div class="banner warn" role="alert">${ic('clock')}<div><b>Faltan ${pendCur} máquinas por registrar</b>Horario ${cur.h} · documento ${dmy(cur.fecha)}. Toca una máquina para registrarla.</div></div>`
      : `<div class="banner ok">${ic('check')}<div><b>Horario ${cur.h} completo</b>Todas las máquinas están registradas o con su estado.</div></div>`;
  let h = bar('Fichas de Parámetros', `Documento ${dmy(docFecha(now(), S.ses.h))} · Turno ${S.ses.t} · ${S.ses.h}`, { back: 'panel', backIcon: 'grid', backLabel: 'Ir al Panel de Planta' }) + '<main>' + ban +
    `<div class="card row sp"><span class="sm"><b>${esc(S.ses.n)}</b><br><span class="muted">Turno ${S.ses.t} · horario ${S.ses.h}</span></span><button class="btn sec sm" data-a="chg">Cambiar</button></div>` +
    `<div class="card"><div class="row sp"><h3>Avance del horario ${cur.h}${TQ('l-hoy', 'Ayuda: pantalla Hoy')}</h3>${pill(pendCur ? 'warn' : 'ok', `${done} de ${maqs.length}`)}</div><div class="bar-track" style="margin-top:8px"><div class="bar-fill" style="width:${pct}%"></div></div></div>`;
  NAVES.forEach(n => {
    const ms = n.ms, d = ms.filter(m => !enInst(m) && !bad(estM(m, cur))).length, t = ms.filter(m => !enInst(m)).length;
    h += `<section class="nave"><h3><span>${n.n}</span><span class="muted sm">${d} de ${t}</span></h3>`;
    ms.forEach(m => {
      if (enInst(m)) { h += `<div class="mrow ro"><span class="mname">${m}</span><span class="mmid"><span class="sm" style="display:block">Línea nueva · sin registro aún</span></span>${pill('dash', 'En instalación')}</div>`; return; }
      const e = estM(m, cur), ep = estM(m, prev); let p, line = '';
      if (e.s === 'ok') { p = pill('ok', 'Registrado', 'check'); line = `${esc(opName(e.reg.operador))} · ${(e.reg.actualizado || '').slice(11, 16) ? hhmm(e.reg.actualizado) : ''} · ${esc(e.reg.codigo || '')}`; }
      else if (e.s === 'stop') { p = pill('mut', 'Detenida', 'pause'); line = `${esc(e.reg.motivo || '')} · ${esc(opName(e.reg.operador))}`; }
      else if (e.s === 'just') { p = pill('mut', 'Justificada', 'check'); line = esc(e.motivo || ''); }
      else if (e.s === 'part') { p = pill('warn', 'Incompleto', 'clock'); line = `${e.reg.nListos || 0} de ${e.reg.nPuntos || 0} puntos`; }
      else { p = pill('warn', 'Pendiente', 'clock'); line = 'Sin registro en este horario'; }
      if (bad(ep)) line = `<b style="color:var(--bad)">Falta ${prev.h}</b>` + (e.s === 'pend' ? '' : ' · ' + line);
      h += `<button class="mrow" data-a="reg" data-m="${m}"><span class="mname">${m}</span><span class="mmid"><span class="sm" style="display:block">${line}</span></span>${p}</button>`;
    });
    h += '</section>';
  });
  const top = constancia().slice(0, 3);
  h += `<div class="card"><h3>¿Primera vez o dudas?${TQ('l-prac', 'Ayuda: ficha de práctica')}</h3><div class="muted sm" style="margin:2px 0 8px">Practica con una ficha de ejemplo: nada se guarda.</div><button class="btn sec full" data-a="prac">Practicar con una ficha de ejemplo</button></div>`;
  h += `<div class="card"><h3>Constancia de la semana${TQ('l-const', 'Ayuda: constancia')}</h3><div class="muted sm" style="margin:2px 0 8px">Registros completos en los últimos 7 días.</div>${top.length ? top.map((r, i) => `<div class="row sp" style="padding:6px 0;border-top:1px solid var(--line)"><span><b>${i + 1}.</b> ${esc(r.name)}</span>${pill('ok', r.ok + ' completos')}</div>`).join('') : '<div class="muted sm">Aún no hay registros esta semana.</div>'}</div>`;
  return h + '</main>';
}
const pracMaq = () => MAQS.filter(m => !enInst(m)).sort((a, b) => tolvasDe(b).length - tolvasDe(a).length)[0];
const hhmm = s => { const d = new Date(s); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
function constancia() {
  const from = addDays(ymd(now()), -7), r = [];
  (OPS || []).filter(o => !o.alias).forEach(o => { const merged = (OPS || []).filter(x => x.alias === o.name).concat(o).flatMap(x => x.recent || []).filter(e => e.f >= from);
    const ok = merged.filter(e => e.ok).length; if (merged.length) r.push({ name: o.name, ok, total: merged.length }); });
  return r.sort((a, b) => b.ok - a.ok || b.total - a.total);
}

/* ----- registro ----- */
function grupos(cat) { const v = cat.puntos.filter(p => p.estado === 'vigente'), g = []; v.forEach(p => { const l = g[g.length - 1]; if (l && l.sec === p.sec) l.items.push(p); else g.push({ sec: p.sec, items: [p] }); }); return g; }
const hid = (f, p) => { if (!p.g) return false; const s = f.cat.puntos.find(q => q.sw && q.sec === p.sec && q.k !== p.k), v = s && f.vals[s.k] && f.vals[s.k].v; return v !== p.g; };
const depOff = (f, p) => {
  const a = f.cat.puntos.find(q => q.sec === p.sec && q.t === 'act' && q.dep === 'sec' && q.k !== p.k);
  if (a && f.vals[a.k] && f.vals[a.k].v === 'DESACTIVADO') return true;
  if (p.g) { const s = f.cat.puntos.find(q => q.sw && q.sec === p.sec && q.k !== p.k), v = s && f.vals[s.k] && f.vals[s.k].v; if (v && v !== p.g) return true; }
  return false;
};
const fmtV = n => String(Math.round(n * 100) / 100).replace('.', ',');
function formAviso(f) {
  const P = f.cat.puntos, fo = P.find(p => /^Forming:/.test(p.label)), ov = P.find(p => /^Oven:/.test(p.label)); if (!fo || !ov) return '';
  const g = p => { const x = f.vals[p.k]; return x && !x.na ? toNum(x.v) : NaN; }, a = g(fo), b = g(ov);
  return a >= b ? 'Aviso: el tiempo de formación debe ser menor que el de calentamiento (según el instructivo de la máquina). Revisa los valores; puedes guardar igual.' : '';
}
function vacChk(v) {
  const n = toNum(v); if (isNaN(n)) return { ok: false, sug: null };
  if (n <= 0 && n >= -1) return { ok: true };
  const a = Math.abs(n); return { ok: false, sug: a <= 1 ? -a : a < 10 ? -a / 10 : null };
}
function pready(f, p) {
  const x = f.vals[p.k]; if (depOff(f, p)) return true; if (!x) return false; if (x.na) return true; const t = p.t || 'num';
  if (p.vac) return vacChk(x.v).ok;
  if (t === 'dos') return x.m === 'OFF' || !!(x.ad && x.un && String(x.v || '').trim());
  if (t === 'nact') return x.m === 'D' || (x.m === 'A' && String(x.v || '').trim() !== '');
  return String(x.v || '').trim() !== '';
}
function serial(f, p) {
  const x = f.vals[p.k] || {}, t = p.t || 'num', base = { k: p.k, sec: p.sec, label: p.label, v: '', na: false };
  if (depOff(f, p) || x.na) return { ...base, na: true, ...(p.g && hid(f, p) ? { nu: true } : {}) };
  if (t === 'dos' && x.m === 'OFF') return { ...base, v: 'APAGADO', off: true };
  if (t === 'dos') { const ok = x.ad && x.un && String(x.v || '').trim(); return { ...base, v: ok ? normNum(x.v) + ' ' + x.un : '', ad: x.ad || '', val: normNum(x.v), un: x.un || '' }; }
  if (t === 'nact') return { ...base, v: x.m === 'D' ? 'DESACTIVADO' : x.m === 'A' ? normNum(x.v) : '' };
  return { ...base, v: normNum(x.v) };
}
function restore(ex, cat) {
  const vals = {}; if (!ex) return vals;
  (ex.puntos || []).forEach(p => { const q = cat.puntos.find(z => z.k === p.k), t = q && q.t || 'num';
    if (t === 'dos') vals[p.k] = p.off || p.v === 'APAGADO' ? { m: 'OFF', ad: '', v: '', un: '', na: !!p.na } : { m: p.ad || p.val ? 'ON' : '', ad: p.ad || '', v: p.val || '', un: p.un || '', na: !!p.na };
    else if (t === 'nact') vals[p.k] = { m: p.v === 'DESACTIVADO' ? 'D' : String(p.v || '').trim() ? 'A' : '', v: p.v === 'DESACTIVADO' ? '' : p.v, na: !!p.na };
    else vals[p.k] = { v: p.v, na: !!p.na }; });
  return vals;
}
function ctl(p, x, ro, na) {
  const t = p.t || 'num', dis = ro || (na ? 'disabled' : '');
  const btns = (ops, cur, a, extra = '') => `<div class="seg opt" role="group" aria-label="${esc(p.label)}">${ops.map(o => `<button ${dis} data-a="${a}" data-k="${p.k}" data-v="${esc(o)}" ${extra} aria-pressed="${cur === o}">${esc(o)}</button>`).join('')}</div>`;
  if (t === 'sel' && p.dd) return `<div class="stk"><select class="in" data-k="${p.k}" ${dis} aria-label="${esc(p.label)}"><option value="">— elige —</option>${(p.opts || []).map(o => `<option value="${esc(o)}"${x.v === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
  if (p.vac && t === 'num') return `<div class="vw"><button type="button" class="vneg" ${dis} data-a="vneg" data-k="${p.k}" aria-label="Poner signo negativo">−</button><input class="in" data-k="${p.k}" ${dis} inputmode="decimal" placeholder="−0,5" value="${esc(x.v ?? '')}" aria-label="${esc(p.label)}"></div>`;
  if (t === 'text') return `<input class="in" data-k="${p.k}" ${dis} placeholder="—" value="${esc(x.v ?? '')}" aria-label="${esc(p.label)}">`;
  if (t === 'onoff' || t === 'act' || t === 'auto' || t === 'sel') return btns(optsDe(p), x.v, 'opt');
  if (t === 'nact') return `<div class="stk">${btns(['ACTIVADO', 'DESACTIVADO'], x.m === 'A' ? 'ACTIVADO' : x.m === 'D' ? 'DESACTIVADO' : '', 'nm')}${x.m === 'A' ? `<input class="in" data-k="${p.k}" ${dis} inputmode="decimal" placeholder="Valor" value="${esc(x.v ?? '')}" aria-label="${esc(p.label)}">` : ''}</div>`;
  if (t === 'dos') { const on = x.m === 'ON' || (x.m === undefined && (x.ad || x.v || x.un)); return `<div class="stk">${btns(['ON', 'OFF'], on ? 'ON' : x.m === 'OFF' ? 'OFF' : '', 'dm')}${on ? `<input class="in" data-ad="${p.k}" ${dis} list="adl" placeholder="¿Qué aditivo?" value="${esc(x.ad ?? '')}" autocomplete="off" aria-label="Tipo de aditivo"><div class="row"><input class="in" data-dv="${p.k}" ${dis} inputmode="decimal" placeholder="Valor" value="${esc(x.v ?? '')}" aria-label="Valor del dosificador"><div class="seg opt">${['rpm', '%'].map(u => `<button ${dis} data-a="un" data-k="${p.k}" data-v="${u}" aria-pressed="${x.un === u}">${u}</button>`).join('')}</div></div>` : ''}</div>`; }
  return `<input class="in" data-k="${p.k}" ${dis} inputmode="decimal" placeholder="—" value="${esc(x.v ?? '')}" aria-label="${esc(p.label)}">`;
}
function formCounts(f) { let n = 0, l = 0; f.cat.puntos.filter(p => p.estado === 'vigente' && !hid(f, p)).forEach(p => { n++; if (pready(f, p)) l++; }); return { n, l }; }
async function abrirReg(maq, prac) {
  S.busy = true; paint();
  try {
    const cat = prac ? JSON.parse(JSON.stringify(await getCatalogo(maq))) : await getCatalogo(maq), fecha = docFecha(now(), S.ses.h); let id = `${maq}_${fecha}_${S.ses.t}`;
    let [ex, doc, hist] = prac ? [null, [], []] : await Promise.all([store.get('registros', id), store.query('registros', [['maq', '==', maq], ['fecha', '==', fecha]]), histFor(maq)]);
    if (ex && ex.horario && ex.horario !== S.ses.h) { id = `${id}_${S.ses.h}`; ex = doc.find(r => r.id === id) || null; }
    const vals = restore(ex, cat), TV = tolvasDe(maq), tolvas = TV.map((tv, i) => { const e = ex && ex.tolvas && ex.tolvas[i]; return e ? { tipo: e.tipo || '', det: matShow(e.det || ''), pct: e.pct || '', off: !!e.off } : (i === 0 && ex ? { tipo: ex.mpTipo || '', det: matShow(ex.mpDetalle || ''), pct: '' } : { tipo: tv.m.length === 1 ? tv.m[0] : '', det: '', pct: '' }); });
    const ro = !!ex && opName(ex.operador) !== opName(S.ses.n) && !S.jefe;
    const rd = prac ? null : await store.get('rendimiento', `${maq}_${fecha}_${S.ses.h}`).catch(() => null);
    S.form = { maq, fecha, id, cat, ex, doc, hist, ro, estado: ex ? ex.estado : 'prod', motivo: ex ? ex.motivo || '' : '', codigo: ex ? ex.codigo || '' : '', tolvas, obs: ex ? ex.obs || '' : '', vals, open: { 0: true }, anom: {}, prop: null, histOpen: false, prac: !!prac };
    if (rd && rd.estado === 'prod' && rd.calc) cat.puntos.filter(p => p.estado === 'vigente').forEach(p => { const x = vals[p.k] || (vals[p.k] = {}); if (x.v !== undefined && String(x.v).trim() !== '' || x.na) return; const kg = /^rendimiento\s*\((kg\/h|kg\/hr)\)/i.test(p.label), pc = /^%\s*rendimiento|^rendimiento\s*\(%\)/i.test(p.label); if (kg && rd.calc.kh) { x.v = String(Math.round(rd.calc.kh * 10) / 10); x.src = 'rend'; } else if (pc && rd.calc.pct !== null && rd.calc.pct !== undefined) { x.v = String(Math.round(rd.calc.pct)); x.src = 'rend'; } });
    { const gi0 = grupos(cat).findIndex(g => g.items.some(p => !hid(S.form, p) && !pready(S.form, p))); if (gi0 > 0) S.form.open = { [gi0]: true }; }
    S.view = 'reg';
  } catch (e) { toast('No se pudo abrir: ' + e.message); }
  S.busy = false; paint();
}
function codMsg(c) {
  if (!c) return '<span class="muted">Digita el código; se valida contra la base de productos.</span>';
  if (PROD[c]) return pill('ok', 'Existe', 'check') + ` <b>${esc(PROD[c])}</b>`;
  return c.length >= 5 ? pill('bad', 'No existe en la base de productos', 'alert') : '<span class="muted">Sigue digitando…</span>';
}
function cambioMsg(f) {
  if (f.estado !== 'prod' || !PROD[f.codigo]) return '';
  const otros = [...new Set(f.doc.filter(r => r.id !== f.id && r.estado !== 'stop' && r.codigo).map(r => r.codigo))].filter(c => c !== f.codigo);
  return otros.length ? `<div class="note" style="margin-top:8px"><b>Cambio de producto.</b> Otro turno de este día corrió ${esc(otros.join(', '))}. Queda en el mismo documento, marcado así.</div>` : '';
}
function propBox(p, f) {
  const t = f.propT || '';
  let h = `<div class="prop"><div class="sm"><b>Proponer al jefe sobre «${esc(p.label)}»</b><br>Queda pendiente hasta que el jefe lo apruebe.</div><div class="row wrap" style="margin-top:6px">${PTIPOS.map(x => `<button class="chip" data-a="propT" data-v="${x[0]}" aria-pressed="${t === x[0]}">${x[1]}</button>`).join('')}</div>`;
  if (t === 'nombre') h += `<label class="f2" for="pnom">Nombre correcto del punto</label><input class="in" id="pnom" value="${esc(f.pnom || '')}">`;
  if (t === 'agregar') h += `<label class="f2" for="pnom">Nombre y unidad del punto nuevo (quedará después de «${esc(p.label)}»)</label><input class="in" id="pnom" value="${esc(f.pnom || '')}" placeholder="Ej. Temp. zona 5 (°C)">`;
  if (t === 'quitar') h += `<label class="f2" for="ptxt">¿Por qué se debe quitar? (no existe, no funciona…)</label><input class="in" id="ptxt" value="${esc(f.ptxt || '')}">`;
  if (t === 'noaplica') h += '<div class="muted sm" style="margin-top:6px">Este punto no se mide nunca en esta máquina.</div>';
  if (t === 'otro') h += `<label class="f2" for="ptxt">Tu observación</label><textarea class="in" id="ptxt">${esc(f.ptxt || '')}</textarea>`;
  if (t) h += `<button class="btn sm" style="margin-top:8px" data-a="propEnv" data-k="${p.k}">Enviar al jefe</button>`;
  return h + '</div>';
}
function propCard(p, conMaq) {
  const antigua = !p.v, tipo = p.tipo, id = esc(p.id);
  let det = '', acc = '';
  if (tipo === 'nombre' || tipo === 'agregar') {
    det = `${antigua ? 'Nombre nuevo (texto libre) → ' : (tipo === 'agregar' ? 'Punto nuevo después de este → ' : 'Nombre nuevo → ')}«${esc(p.nuevo)}»`;
    acc = `<label class="f2" for="pn_${id}">${tipo === 'agregar' ? 'Nombre con el que se creará (puedes corregirlo)' : 'Nombre final (puedes corregirlo antes de aprobar)'}</label><input class="in" id="pn_${id}" value="${esc(p.nuevo)}"><div class="row" style="margin-top:6px"><button class="btn sm" data-a="pap" data-id="${id}">Aprobar</button><button class="btn ghost sm" data-a="pre" data-id="${id}">Rechazar</button></div>`;
  } else {
    det = tipo === 'noaplica' ? 'No aplica nunca en esta máquina' : tipo === 'quitar' ? `Quitar el punto (no existe / no funciona)${p.texto ? ': ' + esc(p.texto) : ''}` : `Observación: ${esc(p.texto || p.nuevo || '')}`;
    acc = `<div class="row" style="margin-top:6px"><button class="btn sm" data-a="pap" data-id="${id}">${tipo === 'quitar' ? 'Eliminar el punto' : tipo === 'noaplica' ? 'Marcar «No aplica»' : 'Marcar como revisada'}</button><button class="btn ghost sm" data-a="pre" data-id="${id}">Rechazar</button></div>`;
  }
  return `<div style="padding:10px 0;border-top:1px solid var(--line)"><b>${conMaq ? esc(p.maq) + ' · ' : ''}${esc(p.label)}</b>${antigua ? ' <span class="pill mut">propuesta antigua</span>' : ''}<div class="muted sm">${esc(opName(p.by))} · ${PTIPO_TXT[tipo] || tipo} · ${det}</div>${acc}</div>`;
}
const findProp = id => ((S.jdata && (S.jdata.props || S.jdata.all)) || []).find(q => q.id === id);
async function aplicarProp(p, nombre) {
  if (!['nombre', 'agregar', 'quitar', 'noaplica'].includes(p.tipo)) return;
  delete CATS[p.maq]; const cat = await getCatalogo(p.maq), i = cat.puntos.findIndex(q => q.k === p.k), pt = cat.puntos[i];
  if (p.tipo === 'nombre') { if (!pt) throw new Error('Ese punto ya no existe en el catálogo'); pt.label = nombre; pt.xl = ''; }
  else if (p.tipo === 'agregar') { const sec = pt ? pt.sec : (cat.puntos[cat.puntos.length - 1] || {}).sec; cat.puntos.splice(i >= 0 ? i + 1 : cat.puntos.length, 0, { k: 'n' + Date.now().toString(36), sec, label: nombre, xl: '', estado: 'vigente' }); }
  else if (p.tipo === 'quitar') { if (pt) cat.puntos.splice(i, 1); }
  else if (p.tipo === 'noaplica') { if (pt) pt.estado = 'noaplica'; }
  await saveCat(cat, p.maq);
}
function vReg() {
  const f = S.form, ro = f.ro ? 'disabled' : '';
  let h = bar('Registrar ' + f.maq, `${NAVES.find(n => n.ms.includes(f.maq)).n} · Turno ${S.ses.t} · ${S.ses.h}`, { back: 'hoy', backLabel: 'Volver al tablero' }) + '<main>' + (f.prac ? `<div class="banner warn prac-ban" role="status">${ic('alert')}<div><b>MODO PRÁCTICA</b>Esta es una copia de una ficha real. Nada de lo que escribas se guarda ni se envía.</div></div>` : '');
  h += `<div class="card"><h2>Documento ${dmy(f.fecha)}${TQ('l-ficha', 'Ayuda: cómo llenar una ficha')}</h2><div class="muted sm">Un documento por máquina y día; este turno llena su columna.</div>${f.ex ? `<div class="note" style="margin-top:8px">Ya existe un registro de ${esc(opName(f.ex.operador))}. ${f.ro ? 'Solo su autor o un jefe puede corregirlo.' : 'Estás corrigiendo ese registro; queda anotado quién y cuándo.'}</div>` : ''}</div>`;
  h += `<div class="seg" role="group" aria-label="Estado de la máquina"><button data-a="est" data-v="prod" ${ro} aria-pressed="${f.estado === 'prod'}">Produciendo</button><button data-a="est" data-v="stop" ${ro} aria-pressed="${f.estado === 'stop'}">Detenida</button></div>`;
  if (f.estado === 'stop') {
    h += `<div class="card"><h3>Motivo de la detención</h3><div class="sel-list">${motivos().map(m => `<button class="mrow" ${ro} data-a="mot" data-v="${esc(m)}" aria-pressed="${f.motivo === m}" style="${f.motivo === m ? 'border-color:var(--accent);background:var(--navy-tint)' : ''}"><span class="mmid"><b>${esc(m)}</b></span>${f.motivo === m ? pill('ok', '', 'check') : ''}</button>`).join('')}</div>
    <label class="f2" for="obs">Observaciones</label><textarea class="in" id="obs" ${ro} placeholder="Opcional">${esc(f.obs)}</textarea></div><button class="btn full" data-a="save" ${ro}>Guardar estado de la máquina</button></main>`;
    return h;
  }
  h += `<div class="card"><label class="f2" style="margin-top:0" for="cod">Código de producto${TQ('l-codigo', 'Ayuda: código y materiales')}</label><input class="in" id="cod" ${ro} inputmode="numeric" placeholder="Ej. 50573" value="${esc(f.codigo)}" autocomplete="off"><div id="codmsg" class="sm" style="margin-top:6px">${codMsg(f.codigo)}</div><div id="cambio">${cambioMsg(f)}</div>
`;
  tolvasDe(f.maq).forEach((tv, i) => { const x = f.tolvas[i] || (f.tolvas[i] = { tipo: '', det: '', pct: '' }), auto = tolvaOff(f, i) && !x.off, off = !!x.off || auto, L = matList(x.tipo || tv.m[0]).filter(n => !(tv.f && x.tipo === 'Compuesto') || tv.f.test(n));
    h += `<label class="f2">${esc(tv.n)}</label>`;
    if (tv.m.length > 1 || i > 0) h += `<div class="seg" role="group" aria-label="Tipo de material de ${esc(tv.n)}">${tv.m.map(t => `<button data-a="mpt" data-i="${i}" data-v="${t}" ${ro} aria-pressed="${!off && x.tipo === t}">${t === 'Rechazado' ? 'Compuesto rechazado' : t}</button>`).join('')}${i > 0 ? `<button data-a="tvoff" data-i="${i}" ${ro || (auto ? 'disabled' : '')} aria-pressed="${off}">No se utiliza</button>` : ''}</div>`;
    if (off) h += `<div class="muted sm" style="margin-top:6px">${auto ? 'La co-extrusora está desactivada: esta tolva queda como «No se utiliza».' : 'Esta tolva hoy no se utiliza: no necesitas indicar material.'}</div>`;
    else if (x.tipo) h += `<label class="f2" for="tvd_${i}">${x.tipo === 'Compuesto' ? '¿Qué compuesto es?' : x.tipo === 'Reciclado' ? '¿Qué tipo de reciclado es?' : x.tipo === 'Rechazado' ? '¿Qué compuesto rechazado es?' : x.tipo === 'Pigmento' ? '¿Qué pigmento o masterbatch es?' : '¿Qué material es?'}</label><div class="row"><input class="in" id="tvd_${i}" data-tv="${i}" ${ro} list="tvl_${i}" placeholder="Toca para elegir de la lista o escribe uno" value="${esc(x.det)}" autocomplete="off">${tv.pct ? `<input class="in" id="tvp_${i}" data-tp="${i}" ${ro} inputmode="decimal" placeholder="%" style="max-width:90px" value="${esc(x.pct)}" aria-label="Porcentaje">` : ''}</div><datalist id="tvl_${i}">${L.map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
  });
  h += `<datalist id="adl">${matList('Aditivo').map(n => `<option value="${esc(n)}">`).join('')}</datalist><div class="muted sm" style="margin-top:4px">Si no está en la lista, escríbelo: queda agregado para todos.</div>`;
  h += `<button class="btn ghost full sm" style="margin-top:12px" data-a="hist" ${PROD[f.codigo] ? '' : 'disabled style="opacity:.5;margin-top:12px"'}>${ic('search')} Última vez que corrió este producto</button><div id="histp">${f.histOpen && PROD[f.codigo] ? '<div class="note" style="margin-top:8px">Buscando…</div>' : ''}</div></div>`;
  const GR = grupos(f.cat);
  h += stepsHtml(f, GR);
  GR.forEach((g, gi) => {
    const k0 = g.items.filter(p => !hid(f, p)), ready = k0.filter(p => pready(f, p)).length, o = f.open[gi], done = ready === k0.length;
    h += `<div class="acc${o ? ' open' : ''}${done ? ' done' : ''}" id="acc_${gi}"><button data-a="sec" data-v="${gi}" aria-expanded="${!!o}"><span class="an"><span class="adot">${done ? ic('check') : gi + 1}</span>${esc(g.sec)}</span><span class="pill ${done ? 'ok' : 'mut'}" id="cnt_${gi}">${ready} de ${k0.length}</span></button>`;
    if (o) { h += '<div class="body">'; k0.forEach(p => { const x = f.vals[p.k] || {}, off = depOff(f, p), na = !!x.na || off;
      h += `<div id="fld_${p.k}" class="fld${na ? ' isna' : ''}${!na && pready(f, p) ? ' rdy' : ''}${(p.t || 'num') !== 'num' ? ' wide' : ''}${p.vac ? ' vac' : ''}"><span class="lb">${esc(p.label)}${x.src === 'rend' ? ' <span class="pill ok sm">del reporte</span>' : ''}</span>${ctl(p, x, ro, na)}<button class="na" ${ro || (off ? 'disabled' : '')} data-a="na" data-k="${p.k}" aria-pressed="${na}" title="Este punto no aplica hoy">N/A</button><button class="more" data-a="prop" data-k="${p.k}" aria-label="Proponer cambio de este punto" title="Proponer cambio">⋯</button><div class="winl" id="w_${p.k}" hidden></div>${/^Forming:/.test(p.label) ? `<div class="winl" id="fw" ${formAviso(f) ? '' : 'hidden'}>${formAviso(f)}</div>` : ''}${p.ayuda ? `<div class="vhint">${esc(p.ayuda)}</div>` : ''}
      ${f.prop === p.k ? propBox(p, f) : ''}</div>`;
      if (p.sw) { const sv = x.v, ot = (p.opts || []).filter(q => q !== sv); h += sv ? `<div class="nu-note">${ot.map(q => esc(q)).join(' · ')}: no utilizada</div>` : `<div class="nu-note">Elige qué opción se está utilizando para ver sus parámetros</div>`; } });
      const nx = GR[gi + 1]; h += `<button class="btn full next ${done ? 'go' : 'sec'}" data-a="next" data-v="${gi}">${done ? 'Sección lista · ' : ''}${nx ? 'Continuar: ' + esc(nx.sec) : 'Ir al resumen'}</button></div>`; }
    h += '</div>'; });
  h += `<div id="resumen">${resumenHtml(f)}</div>`;
  h += `<div class="card"><label class="f2" style="margin-top:0" for="obs">Observaciones</label><textarea class="in" id="obs" ${ro} placeholder="Opcional">${esc(f.obs)}</textarea></div>`;
  const c = formCounts(f);
  return h + `<div class="sticky"><div class="card row sp savebar"><div class="pbar-t"><i id="pbar" style="width:${c.n ? Math.round(100 * c.l / c.n) : 0}%"></i></div><span id="tot" class="sm"><b>${c.l} de ${c.n}</b> puntos listos</span><button class="btn" data-a="save" ${ro}>Guardar registro</button></div></div></main>`;
}
function stepsHtml(f, GR) {
  return `<nav class="steps" id="steps" aria-label="Secciones del registro">${GR.map((g, gi) => { const k0 = g.items.filter(p => !hid(f, p)), r = k0.filter(p => pready(f, p)).length, st = r === k0.length ? 'done' : r ? 'part' : '';
    return `<button id="st_${gi}" class="st ${st}${f.open[gi] ? ' cur' : ''}" data-a="sec" data-v="${gi}" aria-label="${esc(g.sec)}: ${r} de ${k0.length}"><span class="dot">${st === 'done' ? ic('check') : gi + 1}</span><span class="nm">${esc(g.sec)}</span></button>`; }).join('<i class="ln"></i>')}</nav>`;
}
function faltan(f) {
  const out = [], GR = grupos(f.cat);
  if (!f.codigo.trim()) out.push({ t: 'Código de producto', go: 'cod' });
  f.tolvas.forEach((x, i) => { if (tolvaOff(f, i) || x.off) return; const tv = tolvasDe(f.maq)[i]; if (!x.tipo || !String(x.det || '').trim()) out.push({ t: tv.n + ': falta el material', go: 'tvd_' + i }); else if (tv.pct && !String(x.pct || '').trim()) out.push({ t: tv.n + ': falta el %', go: 'tvp_' + i }); });
  GR.forEach((g, gi) => { const n = g.items.filter(p => !hid(f, p) && !pready(f, p)).length; if (n) out.push({ t: `${g.sec}: faltan ${n}`, gi }); });
  return out;
}
function resumenHtml(f) {
  const m = faltan(f);
  if (!m.length) { const nuevo = !f._done; f._done = true; return `<div class="ok-card${nuevo ? ' pop' : ''}"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l8 8 15-17"/></svg><div><b>Todo listo</b><div class="sm">Puedes guardar el registro.</div></div>${nuevo ? '<span class="cf c1"></span><span class="cf c2"></span><span class="cf c3"></span><span class="cf c4"></span><span class="cf c5"></span><span class="cf c6"></span>' : ''}</div>`; }
  f._done = false;
  return `<div class="card falta"><h3>Para completar el registro</h3>${m.map(x => `<button class="fl" data-a="${x.go ? 'goto' : 'sec'}" data-v="${x.go || x.gi}">${esc(x.t)}<span aria-hidden="true">›</span></button>`).join('')}</div>`;
}
function scrollAcc(v) { const e = $('#acc_' + v); if (e) scrollTo({ top: e.getBoundingClientRect().top + scrollY - 76, behavior: 'smooth' }); const n = $('#steps'), t = $('#st_' + v); if (n && t) n.scrollTo({ left: t.offsetLeft - n.clientWidth / 2 + t.clientWidth / 2 }); }
function updCounts() {
  const f = S.form; if (!f) return; const c = formCounts(f), t = $('#tot'); if (t) t.innerHTML = `<b>${c.l} de ${c.n}</b> puntos listos`;
  grupos(f.cat).forEach((g, gi) => { const k0 = g.items.filter(p => !hid(f, p)), r = k0.filter(p => pready(f, p)).length, ok = r === k0.length, el = $('#cnt_' + gi); if (el) { el.textContent = `${r} de ${k0.length}`; el.className = 'pill ' + (ok ? 'ok' : 'mut'); }
    const st = $('#st_' + gi); if (st) { st.classList.toggle('done', ok); st.classList.toggle('part', !ok && r > 0); const d = st.querySelector('.dot'); if (d) d.innerHTML = ok ? ic('check') : gi + 1; }
    const ac = $('#acc_' + gi); if (ac) { ac.classList.toggle('done', ok); const ad = ac.querySelector('.adot'); if (ad) ad.innerHTML = ok ? ic('check') : gi + 1; }
    k0.forEach(p => { const e = $('#fld_' + p.k); if (e) { const x = f.vals[p.k] || {}; e.classList.toggle('rdy', !(x.na || depOff(f, p)) && pready(f, p)); } }); });
  const rs = $('#resumen'); if (rs) rs.innerHTML = resumenHtml(f); const pb = $('#pbar'); if (pb) pb.style.width = (c.n ? Math.round(100 * c.l / c.n) : 0) + '%';
}
function vacAviso(k, c, v) {
  const w = $('#w_' + k); if (!w) return;
  const sg = c.sug != null ? fmtV(c.sug) : null;
  w.hidden = false;
  w.innerHTML = c.ok === false && isNaN(toNum(v)) ? `Escribe el vacío con signo menos y número, por ejemplo −0,5.<div class="row"><button class="btn ghost sm" data-a="fix" data-k="${k}">Corregir</button></div>`
    : `El vacío es presión <b>negativa</b> (de 0 a −1 bar). ${sg ? `¿Quisiste decir <b>−${fmtV(Math.abs(c.sug))}</b>?` : 'Revisa el valor del vacuómetro.'}<div class="row">${sg ? `<button class="btn sm" data-a="vfix" data-k="${k}" data-v="${String(c.sug).replace('.', ',')}">Usar ${sg}</button>` : ''}<button class="btn ghost sm" data-a="fix" data-k="${k}">Corregir</button></div>`;
}
async function guardarReg() {
  const f = S.form; if (!f || f.ro) return;
  if (f.prac) { S.form = null; toast('Práctica terminada: no se guardó nada. ¡Así se llena una ficha real!'); return go('hoy'); }
  if (f.estado === 'stop' && !f.motivo) return toast('Elige el motivo de la detención');
  if (f.estado === 'prod' && f.codigo && !PROD[f.codigo]) return toast('Ese código no existe en la base de productos');
  if (f.estado === 'prod') { const bad = f.cat.puntos.find(p => p.estado === 'vigente' && p.vac && !hid(f, p) && !depOff(f, p) && f.vals[p.k] && !f.vals[p.k].na && String(f.vals[p.k].v || '').trim() !== '' && !vacChk(f.vals[p.k].v).ok);
    if (bad) { const gi = grupos(f.cat).findIndex(g => g.items.some(q => q.k === bad.k)); f.open[gi] = true; paint(); toast(`Vacío mal escrito: «${bad.label}». Debe ser negativo, de 0 a −1 bar`);
      setTimeout(() => { const e = $('#fld_' + bad.k); if (e) { e.scrollIntoView({ block: 'center', behavior: 'smooth' }); const i = $(`input[data-k="${bad.k}"]`, e); if (i) { i.dispatchEvent(new Event('change', { bubbles: true })); } } }, 80); return; } }
  if (f.estado === 'prod') for (let i = 0; i < f.tolvas.length; i++) { const x = f.tolvas[i]; if (tolvaOff(f, i)) { x.off = true; x.tipo = ''; x.det = ''; x.pct = ''; } if (!x.off && x.tipo && x.det.trim()) x.det = await asegurarMaterial(x.tipo, x.det); }
  if (f.estado === 'prod') for (const p of f.cat.puntos) { const x = f.vals[p.k]; if (p.t === 'dos' && x && x.ad && x.ad.trim()) x.ad = await asegurarMaterial('Aditivo', x.ad); }
  const tv0 = f.tolvas[0] || { tipo: '', det: '' }, TV = tolvasDe(f.maq);
  const t = iso(), vig = f.cat.puntos.filter(p => p.estado === 'vigente');
  const reg = { id: f.id, maq: f.maq, fecha: f.fecha, turno: S.ses.t, horario: S.ses.h, operador: f.ex ? f.ex.operador : S.ses.n, estado: f.estado, motivo: f.estado === 'stop' ? f.motivo : '', codigo: f.estado === 'prod' ? f.codigo : '', producto: f.estado === 'prod' ? (PROD[f.codigo] || '') : '',
    mpTipo: f.estado === 'prod' ? tv0.tipo : '', mpDetalle: f.estado === 'prod' ? tv0.det : '', tolvas: f.estado === 'prod' ? f.tolvas.map((x, i) => ({ n: TV[i] ? TV[i].n : 'Tolva', tipo: x.tipo, det: x.det, pct: normNum(x.pct), ...(TV[i] && TV[i].pct ? { rp: 1 } : {}), ...(x.off ? { off: true } : {}) })) : [], obs: f.obs, puntos: f.estado === 'prod' ? vig.map(p => serial(f, p)) : [],
    creado: f.ex ? f.ex.creado : t, actualizado: t, hist: (f.ex ? (f.ex.hist || []).concat([{ at: t, by: S.ses.n }]) : []).slice(-10) };
  reg.completo = completo(reg); reg.nPuntos = reg.puntos.length; reg.nListos = reg.puntos.filter(listo).length;
  S.busy = true; paint();
  try {
    const r = await guardar(store.set('registros', reg.id, reg));
    delete HIST[f.maq];
    store.get('operadores', slug(S.ses.n)).then(async o => { o = o || { name: S.ses.n }; const rec = (o.recent || []).filter(e => e.id !== reg.id); rec.push({ id: reg.id, f: reg.fecha, ok: reg.completo }); o.recent = rec.slice(-60); o.turno = S.ses.t; await store.set('operadores', slug(S.ses.n), o); OPS_AT = 0; }).catch(() => { });
    toast(r === 'pend' ? 'Guardado en el celular; se enviará cuando haya señal' : reg.completo ? 'Registro completo guardado' : `Guardado como incompleto: ${reg.nListos} de ${reg.nPuntos} puntos`);
    S.form = null; S.view = 'hoy';
  } catch (e) { toast('No se pudo guardar: ' + e.message); }
  S.busy = false; await ensureHoy(); paint();
}

/* ----- consultar ----- */
function vCons() {
  const c = S.cons;
  let h = bar('Consultar', 'Último dato por máquina y producto', { back: 'panel', backIcon: 'grid', backLabel: 'Ir al Panel de Planta' }) + `<main><div class="card"><div class="row sp" style="margin-bottom:6px"><b class="sm">Buscar el último dato</b>${TQ('l-cons', 'Ayuda: consultar')}</div><div class="row wrap"><div style="flex:1;min-width:110px"><label class="f" for="cm">Máquina</label><select class="in" id="cm">${MAQS.map(m => `<option ${m === c.m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
  <div style="flex:2;min-width:160px"><label class="f" for="cq">Código o nombre del producto</label><input class="in" id="cq" placeholder="Ej. 50573 o conduit" value="${esc(c.q)}" autocomplete="off"></div></div>
  <button class="btn full" style="margin-top:10px" data-a="cbuscar">${ic('search')} Buscar</button>
  ${c.res.length ? `<div class="sel-list">${c.res.map(([k, n]) => `<button class="res" data-a="cpick" data-v="${k}"><b>${k}</b> · ${esc(n)}</button>`).join('')}</div>` : ''}</div>`;
  if (c.busy) return h + '<div class="note">Buscando…</div></main>';
  if (c.regs === null) return h + '<div class="note">Elige máquina y producto para ver los últimos datos ingresados.</div></main>';
  h += `<div class="muted sm"><b>${esc(PROD[c.cod] || c.cod)}</b></div><div class="sub" role="group" aria-label="Filtrar por turno">${[['todos', 'Todos'], ['1', 'Turno 1'], ['2', 'Turno 2'], ['3', 'Turno 3']].map(t => `<button class="chip" data-a="ct" data-v="${t[0]}" aria-pressed="${c.t === t[0]}">${t[1]}</button>`).join('')}</div>`;
  const RF = c.regs.filter(r => r.estado !== 'stop' && (c.t === 'todos' || r.turno === c.t)).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.turno.localeCompare(a.turno)).slice(0, 6);
  if (!RF.length) return h + `<div class="note">No hay registros de ${c.t === 'todos' ? 'ese producto' : 'ese turno'} en ${c.m}. Es la primera vez que se corre aquí o aún no se ha registrado.</div></main>`;
  h += `<div class="card"><h3>Últimos registros</h3>${RF.map(r => `<div class="row sp" style="padding:8px 0;border-top:1px solid var(--line)"><span><b>${dmy(r.fecha)}</b><br><span class="muted sm">Turno ${r.turno} · ${r.horario} · ${esc(opName(r.operador))}</span></span>${pill('mut', r.mpTipo ? r.mpTipo + (r.mpDetalle ? ': ' + matShow(r.mpDetalle) : '') : '—')}</div>`).join('')}</div>`;
  const keys = [], seen = {}; RF.forEach(r => (r.puntos || []).forEach(p => { if (!seen[p.k]) { seen[p.k] = p; keys.push(p); } }));
  h += `<div class="scroll"><table class="tbl"><thead><tr><th>Punto</th>${RF.map(r => `<th>${dmy(r.fecha).slice(0, 5)} · T${r.turno}</th>`).join('')}</tr></thead><tbody>`;
  let sec = null; keys.forEach(p => { if (p.sec !== sec) { sec = p.sec; h += `<tr><th colspan="${RF.length + 1}" style="background:var(--navy-tint)">${esc(sec)}</th></tr>`; }
    h += `<tr><td>${esc(p.label)}</td>${RF.map(r => { const x = (r.puntos || []).find(q => q.k === p.k); return `<td class="n">${x ? (x.na ? 'N/A' : esc(x.v)) : ''}</td>`; }).join('')}</tr>`; });
  return h + '</tbody></table></div></main>';
}
function buscarProd(q) { q = q.trim().toLowerCase(); if (!q) return []; if (PROD[q]) return [[q, PROD[q]]]; return Object.entries(PROD).filter(([k, n]) => k.startsWith(q) || n.toLowerCase().includes(q)).slice(0, 8); }
async function consultar(cod) {
  const c = S.cons; c.cod = cod; c.res = []; c.busy = true; paint();
  try { c.regs = await store.query('registros', [['maq', '==', c.m], ['codigo', '==', cod]]); } catch (e) { toast('No se pudo consultar: ' + e.message); c.regs = []; }
  c.busy = false; paint();
}

/* ----- jefe ----- */
function matCard(t) {
  const L = matList(t), tt = t === 'Rechazado' ? 'Compuestos rechazados' : t + 's';
  return `<div class="card"><h3>${tt} disponibles</h3><div class="muted sm" style="margin:2px 0 8px">Es la lista que ve el operador. Los operadores pueden agregar nuevos al registrar; aquí los ordenas.</div>${L.map((c, i) => `<div class="row sp" style="padding:6px 0;border-top:1px solid var(--line)"><span>${esc(c)}</span><span class="row"><button class="btn ghost sm" data-a="mren" data-t="${t}" data-i="${i}">Renombrar</button><button class="btn ghost sm" style="color:var(--bad)" data-a="mdel" data-t="${t}" data-i="${i}">Eliminar</button></span></div>`).join('')}<div class="row" style="margin-top:8px"><input class="in" id="nm_${t}" placeholder="Nuevo ${t.toLowerCase()}"><button class="btn sm" data-a="madd" data-t="${t}">Agregar</button></div></div>`;
}
function dupPairs() {
  const out = [];
  ['Compuesto', 'Reciclado', 'Aditivo', 'Pigmento', 'Rechazado'].forEach(t => { const L = matList(t); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (parecidos(L[i], L[j])) out.push({ t, a: L[i], b: L[j] }); });
  return out;
}
function dupCard() {
  if (!S.dup) return `<div class="card"><h3>Revisar duplicados</h3><div class="muted sm" style="margin:2px 0 8px">Busca nombres de materiales que parecen el mismo (mayúsculas, tildes, letras de más).</div><button class="btn sec full" data-a="mdup">Buscar duplicados</button></div>`;
  const P = dupPairs();
  return `<div class="card"><h3>Posibles duplicados</h3>${P.length ? P.map((p, n) => `<div style="padding:8px 0;border-top:1px solid var(--line)"><span class="pill mut">${p.t}</span> <b>${esc(p.a)}</b> ≈ <b>${esc(p.b)}</b><div class="row wrap" style="margin-top:6px"><button class="btn sm" data-a="mfus" data-n="${n}" data-keep="a">Dejar «${esc(p.a)}»</button><button class="btn sm" data-a="mfus" data-n="${n}" data-keep="b">Dejar «${esc(p.b)}»</button></div></div>`).join('') + '<div class="muted sm" style="margin-top:6px">Al fusionar, los registros antiguos se muestran con el nombre que dejes.</div>' : '<div class="muted sm" style="margin-top:6px">No se encontraron duplicados.</div>'}<button class="btn ghost sm" style="margin-top:8px" data-a="mdupx">Cerrar</button></div>`;
}
function repCard() {
  const R = S.rep;
  return `<div class="card"><h3>Registros incompletos por tolva sin uso</h3><div class="muted sm" style="margin:2px 0 8px">Busca registros que solo quedaron «incompletos» porque una tolva secundaria sin uso estaba vacía, y los marca como completos (tolva «No se utiliza»). Los que tienen otros puntos faltantes no se tocan.</div>${R == null ? '<button class="btn sec full" data-a="repver">Buscar registros</button>' : `<div class="note">${R.busy ? 'Trabajando…' : R.done ? `Listo: ${R.n} registro${R.n === 1 ? '' : 's'} corregido${R.n === 1 ? '' : 's'}.` : `Se encontraron <b>${R.n}</b> registro${R.n === 1 ? '' : 's'} para corregir.`}</div>${!R.busy && !R.done && R.n ? '<button class="btn full" style="margin-top:8px" data-a="repok">Corregir ahora</button>' : ''}<button class="btn ghost sm" style="margin-top:8px" data-a="repx">Cerrar</button>`}</div>`;
}
function ajustesCard() {
  const A = S.aj;
  let h = `<div class="card"><h3>Ajustes acordados${TQ('j-ajustes', 'Ayuda: ajustes acordados')}</h3><div class="muted sm" style="margin:2px 0 8px">Aplica de una vez los cambios de catálogo acordados. Se puede repetir sin riesgo: lo ya aplicado se omite. Haz antes un respaldo (Jefe → Fichas de Parámetros → Exportar y respaldo).</div>`;
  if (!A) return h + '<button class="btn sec full" data-a="ajver">Ver qué se aplicaría</button></div>';
  if (A.busy) return h + '<div class="note">Trabajando…</div></div>';
  h += A.plan.map(x => `<div class="row sp" style="padding:6px 0;border-top:1px solid var(--line)"><span class="sm"><b>${x.a.maq}</b> · ${esc(x.a.txt)}</span>${pill(x.st === 'pend' ? 'warn' : x.st === 'ya' ? 'ok' : 'bad', x.st === 'pend' ? (x.a.op === 'resolver' ? x.n + ' propuestas' : x.n > 1 ? x.n + ' puntos' : 'Por aplicar') : x.st === 'ya' ? 'Ya aplicado' : 'No encontrado')}</span></div>`).join('');
  const n = A.plan.filter(x => x.st === 'pend').length;
  return h + `${A.msg ? `<div class="note" style="margin-top:8px">${A.msg}</div>` : ''}<div class="row" style="margin-top:8px"><button class="btn" data-a="ajok" ${n ? '' : 'disabled style="opacity:.5"'}>Aplicar ${n} ajuste${n === 1 ? '' : 's'}</button><button class="btn ghost" data-a="ajx">Cerrar</button></div></div>`;
}
async function planAjustes() {
  const plan = []; Object.keys(CATC).forEach(k => delete CATC[k]); const PP = (await store.list('propuestas')).filter(p => p.estado === 'pend');
  for (const a of AJUSTES) {
    if (a.op === 'resolver') { const ids = PP.filter(p => a.items.some(it => it[0] === p.maq && clave(it[1]) === clave(p.label))).map(p => p.id); plan.push({ a, st: ids.length ? 'pend' : 'ya', n: ids.length, ks: [], ids }); continue; }
    const cat = CATC[a.maq] || (CATC[a.maq] = await (delete CATS[a.maq], getCatalogo(a.maq))), P = cat.puntos; let pts = [], st = 'ya';
    const L = (p, l) => clave(p.label) === clave(l) && (!a.sec || clave(p.sec) === clave(a.sec));
    if (a.op === 'del') pts = P.filter(p => L(p, a.label));
    else if (a.op === 'delsec') pts = P.filter(p => clave(p.sec) === clave(a.sec));
    else if (a.op === 'ren') { pts = P.filter(p => clave(p.label) === clave(a.label) && p.label !== a.nuevo); if (!pts.length && !P.some(p => clave(p.label) === clave(a.nuevo))) st = 'nf'; }
    else if (a.op === 'tipo') { const all = P.filter(p => L(p, a.label)); if (!all.length) continue; pts = all.filter(p => (p.t || 'num') !== a.t || Object.keys(a.props || {}).some(k => JSON.stringify(p[k]) !== JSON.stringify(a.props[k]))); }
    else if (a.op === 'vac') pts = P.filter(p => /vac[ií]o/i.test(p.label) && /bar/i.test(p.label) && (p.t || 'num') === 'num' && !p.vac);
    else if (a.op === 'newsec') { if (P.some(p => clave(p.sec) === clave(a.sec))) st = 'ya'; else { const r = P.filter(p => clave(p.sec) === clave(a.after)).pop(); if (r) pts = [r]; else st = 'nf'; } }
    else if (a.op === 'heb') { pts = P.filter(p => clave(p.label) === clave(a.label)); if (!pts.length) st = P.some(p => clave(p.label) === clave(a.names[0])) ? 'ya' : 'nf'; }
    else if (a.op === 'dos') { const all = P.filter(p => clave(p.label) === clave(a.label)); pts = all; if (!all.length) st = P.some(p => clave(p.label) === clave(a.nuevo) && p.t === 'dos') ? 'ya' : 'nf'; }
    else if (a.op === 'add') {
      if (P.some(p => clave(p.label) === clave(a.nuevo) && clave(p.sec) === clave(a.sec))) st = 'ya';
      else { const ref = a.after ? P.find(p => clave(p.label) === clave(a.after) && clave(p.sec) === clave(a.sec)) : P.find(p => clave(p.sec) === clave(a.sec)); if (ref) pts = [ref]; else st = 'nf'; }
    } else if (a.op === 'repsec') { const sec = P.filter(p => clave(p.sec) === clave(a.sec)); if (sec.some(p => clave(p.label) === clave(a.primero))) st = 'ya'; else pts = sec; if (!sec.length && st === 'ya') st = 'nf'; }
    else if (a.op === 'rebuild') { const sec = P.filter(p => clave(p.sec) === clave(a.sec)); if (!sec.length) st = 'nf'; else if (a.items.every(it => sec.some(p => clave(p.label) === clave(it.l)))) st = 'ya'; else pts = sec; }
    else if (a.op === 'first') { const sec = P.filter(p => clave(p.sec) === clave(a.sec)), d = sec.filter(p => p.t === 'dos'); if (!d.length) continue; const l0 = Math.max(0, sec.findIndex(p => !(p.t === 'act' && p.dep === 'sec'))); if (!sec.slice(l0, l0 + d.length).every(p => p.t === 'dos')) pts = d; }
    else if (a.op === 'move') { const pt = P.find(p => clave(p.label) === clave(a.label)); if (!pt) st = 'nf'; else if (clave(pt.sec) !== clave(a.to)) pts = [pt]; }
    if (pts.length) st = 'pend';
    plan.push({ a, st, n: pts.length, ks: pts.map(p => p.k) });
  }
  return plan;
}
const CATC = {};
function itemPunto(it, sec, q) {
  q.sec = sec; q.estado = 'vigente'; q.label = it.l;
  if (it.t) { q.t = it.t; if (it.opts) q.opts = it.opts; } if (it.noanom) q.noanom = true; if (it.g) q.g = it.g; if (it.sw) q.sw = true; if (it.dd) q.dd = true; if (it.vac) q.vac = true; if (it.ayuda) q.ayuda = it.ayuda;
  return q;
}
const nk = (() => { let c = 0; return () => 'n' + Date.now().toString(36) + (c++).toString(36); })();
async function aplicarAjustes() {
  const plan = S.aj.plan.filter(x => x.st === 'pend' && x.a.op !== 'resolver'), porMaq = {};
  plan.forEach(x => (porMaq[x.a.maq] = porMaq[x.a.maq] || []).push(x));
  const kRes = {}; let hechos = 0;
  for (const maq of Object.keys(porMaq)) {
    delete CATS[maq]; const cat = await getCatalogo(maq);
    for (const x of porMaq[maq]) {
      const a = x.a, has = k => x.ks.includes(k);
      if (a.op === 'ren') cat.puntos.filter(p => has(p.k)).forEach(p => { p.label = a.nuevo; p.xl = ''; });
      else if (a.op === 'tipo') cat.puntos.filter(p => has(p.k)).forEach(p => { p.t = a.t; Object.assign(p, a.props || {}); });
      else if (a.op === 'vac') cat.puntos.filter(p => has(p.k)).forEach(p => { p.vac = true; });
      else if (a.op === 'newsec') { let j = -1; cat.puntos.forEach((p, n) => { if (clave(p.sec) === clave(a.after)) j = n; }); cat.puntos.splice(j < 0 ? cat.puntos.length : j + 1, 0, ...a.items.map(it => itemPunto(it, a.sec, { k: nk(), sec: a.sec, xl: '', estado: 'vigente' }))); }
      else if (a.op === 'dos') cat.puntos.filter(p => has(p.k)).forEach(p => { p.t = 'dos'; p.label = a.nuevo; p.xl = ''; });
      else if (a.op === 'heb') { const i = cat.puntos.findIndex(p => has(p.k)), p0 = cat.puntos[i]; cat.puntos.splice(i, 1, ...a.names.map((nm, j) => ({ ...p0, k: j === 0 ? p0.k : nk(), label: nm, xl: '', ...(a.props || {}) }))); }
      else if (a.op === 'add') { const i = cat.puntos.findIndex(p => p.k === x.ks[0]); if (i >= 0) cat.puntos.splice(a.after ? i + 1 : i, 0, { k: nk(), sec: cat.puntos[i].sec, label: a.nuevo, xl: '', estado: 'vigente', ...(a.props || {}) }); }
      else if (a.op === 'repsec') { const i = cat.puntos.findIndex(p => has(p.k)), sec = cat.puntos[i].sec; cat.puntos = cat.puntos.filter(p => !has(p.k)); cat.puntos.splice(i, 0, ...a.nuevos.map(n => ({ k: nk(), sec, label: n[0], xl: '', estado: 'vigente', ...(n[1] ? { t: n[1], opts: n[2] } : {}) }))); }
      else if (a.op === 'rebuild') {
        const i = cat.puntos.findIndex(p => clave(p.sec) === clave(a.sec)), sec = cat.puntos[i].sec, old = cat.puntos.filter(p => clave(p.sec) === clave(a.sec)), used = new Set();
        const nuevos = a.items.map(it => { const o = [it.l, it.from, it.from2].filter(Boolean).map(l => old.find(p => !used.has(p.k) && clave(p.label) === clave(l))).find(Boolean); if (o) used.add(o.k);
          const q = o ? { ...o } : { k: nk(), sec, xl: '', estado: 'vigente' }; if (o && clave(o.label) !== clave(it.l)) q.xl = ''; return itemPunto(it, sec, q); });
        cat.puntos = cat.puntos.filter(p => clave(p.sec) !== clave(a.sec)); cat.puntos.splice(i, 0, ...nuevos);
      }
      else if (a.op === 'first') { const rest = cat.puntos.filter(p => clave(p.sec) === clave(a.sec) && !has(p.k)), d = cat.puntos.filter(p => has(p.k)), l0 = Math.max(0, rest.findIndex(p => !(p.t === 'act' && p.dep === 'sec'))), ref = rest[l0]; cat.puntos = cat.puntos.filter(p => !has(p.k)); const j = ref ? cat.puntos.findIndex(p => p.k === ref.k) : cat.puntos.length; cat.puntos.splice(j, 0, ...d); }
      else if (a.op === 'move') { const i = cat.puntos.findIndex(p => has(p.k)), pt = cat.puntos.splice(i, 1)[0]; pt.sec = a.to; let j = -1; cat.puntos.forEach((p, n) => { if (clave(p.sec) === clave(a.to)) j = n; }); cat.puntos.splice(j < 0 ? cat.puntos.length : j + 1, 0, pt); }
      else cat.puntos = cat.puntos.filter(p => !has(p.k));
      (kRes[maq] = kRes[maq] || []).push(...(['add', 'tipo', 'dos', 'heb', 'first', 'newsec', 'vac'].includes(a.op) ? [] : x.ks)); hechos++;
    }
    await saveCat(cat, maq);
  }
  let res = 0;
  for (const maq of Object.keys(kRes)) {
    const props = (await store.query('propuestas', [['maq', '==', maq]])).filter(p => p.estado === 'pend' && kRes[maq].includes(p.k));
    for (const p of props) { await store.update('propuestas', p.id, { estado: 'ok', resuelta: iso(), por: 'Ajustes acordados' }); res++; }
  }
  for (const x of S.aj.plan.filter(z => z.st === 'pend' && z.a.op === 'resolver')) for (const id of x.ids) { await store.update('propuestas', id, { estado: x.a.estado || 'ok', resuelta: iso(), por: x.a.por || 'Resuelta por las versiones 1.3' }); res++; hechos++; }
  return { hechos, res };
}
// Registros que quedaron incompletos solo porque una tolva secundaria sin uso estaba vacía
async function tolvasVacias(aplicar) {
  const regs = await store.list('registros'), fix = [];
  regs.filter(r => r.estado === 'prod' && !r.completo && (r.tolvas || []).some((t, i) => i > 0 && !t.off && !(t.tipo && String(t.det || '').trim()))).forEach(r => {
    const c = { ...r, tolvas: r.tolvas.map((t, i) => i > 0 && !t.off && !(t.tipo && String(t.det || '').trim()) ? { ...t, tipo: '', det: '', pct: '', off: true } : t) };
    if (completo(c)) fix.push(c);
  });
  if (aplicar) for (const c of fix) await store.update('registros', c.id, { tolvas: c.tolvas, completo: true });
  return fix.length;
}
function xlsxSimple(nombreHoja, filas, anchos) {
  const JS = globalThis.JSZip, z = new JS(), x = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  const col = i => String.fromCharCode(65 + i);
  const rows = filas.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => `<c r="${col(ci)}${ri + 1}" t="inlineStr"${ri === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${x(v)}</t></is></c>`).join('')}</row>`).join('');
  z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  z.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x(nombreHoja)}" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  z.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  z.file('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>');
  z.file('xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${(anchos || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData></worksheet>`);
  return z.generateAsync({ type: 'uint8array' });
}

function vJefe() {
  let h = bar('Panel del jefe', 'Gestión de cada herramienta', { back: 'panel', backIcon: 'grid', backLabel: 'Ir al Panel de Planta' }) + '<main>';
  if (!S.jefe) return h + `<div class="card" style="text-align:center"><h2>Ingresa tu PIN</h2><div class="muted sm" style="margin-bottom:6px">Un PIN compartido por los tres jefes.</div><label class="f2" for="jn">Tu nombre</label><input class="in" id="jn" autocomplete="off" placeholder="Para dejar registro de lo que apruebas">
  <label class="f2" for="jp">PIN</label><input class="in" id="jp" type="password" inputmode="numeric" autocomplete="off"></div>${S.setupErr ? `<div class="err">${esc(S.setupErr)}</div>` : ''}<button class="btn full" data-a="jgo">Entrar</button></main>`;
  h += `<div class="row sp"><span class="sm muted">Jefe: <b>${esc(S.jefe.name)}</b></span><button class="btn ghost sm" data-a="jout">Salir</button></div>`;
  h += `<div class="card" style="padding:4px 14px">${JG.map(g => { const open = S.jgrp === g.id, on = g.tabs.some(t => t[0] === S.jtab); return `<div style="border-top:1px solid var(--line)"><button class="mrow" style="width:100%;border:0;background:transparent" data-a="jg" data-v="${g.id}" aria-expanded="${open}"><span class="mic">${ic(g.ic)}</span><span class="mmid"><b>${g.t}</b>${on && !open ? `<span class="muted sm" style="display:block">${g.tabs.find(t => t[0] === S.jtab)[1]}</span>` : ''}</span><span style="display:inline-flex;transform:rotate(${open ? 90 : 0}deg);transition:transform .2s">${ic('chev')}</span></button>${open ? `<div class="tabs" style="padding:0 0 10px">${g.tabs.map(t => `<button class="chip" data-a="jt" data-v="${t[0]}" aria-pressed="${S.jtab === t[0]}">${t[1]}</button>`).join('')}</div>` : ''}</div>`; }).join('')}</div>`;
  const d = S.jdata;
  if (S.jtab === 'cump') {
    h += `<div class="card"><label class="f2" style="margin-top:0" for="jfecha">Documento (fecha)</label><input class="in" id="jfecha" type="date" value="${S.jf.fecha}"></div>`;
    if (!d || d.tab !== 'cump') return h + '<div class="note">Cargando…</div></main>';
    h += `<div class="card"><h3>Cumplimiento por máquina${TQ('j-cump', 'Ayuda: cumplimiento')}</h3><div class="muted sm" style="margin:2px 0 8px">Columnas por horario; toca una celda pendiente para justificarla. Los turnos rotan: cada registro guarda su turno.</div><div class="grid3"><span></span>${['N', 'M', 'T'].map(x => `<b class="sm" style="text-align:center">${x}</b>`).join('')}`;
    MAQS.forEach(m => { h += `<b>${m}</b>`; ['N', 'M', 'T'].forEach(x => { if (enInst(m)) { h += '<span class="cellb">—</span>'; return; }
      const rs = d.regs.filter(r => r.maq === m && r.horario === x), j = d.just.find(q => q.id === `${S.jf.fecha}_${m}_${x}`), e = estadoBloque(rs, j);
      const lab = { ok: pill('ok', 'T' + (e.reg || {}).turno, 'check'), stop: pill('mut', 'T' + (e.reg || {}).turno, 'pause'), just: pill('mut', 'Just.', 'check'), part: pill('warn', 'Incomp.', 'clock'), pend: '<span class="muted">·</span>' }[e.s];
      h += `<button class="cellb" data-a="jjust" data-m="${m}" data-h="${x}" aria-label="${m} horario ${x}">${lab}</button>`; }); });
    h += '</div></div>';
    if (S.modal && S.modal.t === 'just') { const mo = S.modal; h += `<div class="card"><h3>Justificar ${mo.m} · horario ${mo.h}</h3><div class="sel-list">${motivos().map(x => `<button class="mrow" data-a="jmot" data-v="${esc(x)}"><span class="mmid"><b>${esc(x)}</b></span></button>`).join('')}</div><label class="f2" for="jotro">Otro motivo</label><input class="in" id="jotro" placeholder="Escribe el motivo"><div class="row" style="margin-top:8px"><button class="btn" data-a="jmotOtro">Guardar</button><button class="btn ghost" data-a="jquitarJ">Quitar justificación</button><button class="btn ghost" data-a="jcerrar">Cerrar</button></div></div>`; }
    const cs = constancia();
    h += `<div class="card"><h3>Constancia (últimos 7 días)</h3>${cs.length ? `<table class="tbl"><thead><tr><th>Operador</th><th>Completos</th><th>Total</th></tr></thead><tbody>${cs.map(r => `<tr><td>${esc(r.name)}</td><td class="n">${r.ok}</td><td class="n">${r.total}</td></tr>`).join('')}</tbody></table>` : '<div class="muted sm">Sin registros esta semana.</div>'}</div>`;
  }
  if (S.jtab === 'pend') {
    if (!d || d.tab !== 'pend') return h + '<div class="note">Cargando…</div></main>';
    const all = d.all.slice().sort((a, b) => a.maq.localeCompare(b.maq) || String(a.at).localeCompare(String(b.at)));
    h += `<div class="card"><div class="row sp"><div><h3>Pendientes de todas las máquinas${TQ('j-prop', 'Ayuda: pendientes')}</h3><div class="muted sm">${all.length} propuesta${all.length === 1 ? '' : 's'} por resolver</div></div><button class="btn sec sm" data-a="pexp">${ic('dl')} Exportar a Excel</button></div><div id="pxmsg" class="sm"></div>${all.length ? all.map(p => propCard(p, true)).join('') : '<div class="muted sm" style="margin-top:8px">No hay propuestas pendientes.</div>'}</div>`;
  }
  if (S.jtab === 'cat') {
    h += `<div class="card"><label class="f2" style="margin-top:0" for="jm">Máquina</label><select class="in" id="jm">${MAQS.map(m => `<option ${m === S.jf.maq ? 'selected' : ''}>${m}</option>`).join('')}</select></div>`;
    if (!d || d.tab !== 'cat') return h + '<div class="note">Cargando…</div></main>';
    const cat = d.cat;
    h += `<div class="card"><h3>Solicitudes pendientes de ${S.jf.maq}</h3>${d.props.length ? d.props.map(p => propCard(p, false)).join('') : '<div class="muted sm">No hay solicitudes.</div>'}</div>`;
    h += `<div class="card"><div class="row sp"><div><h3>Puntos de ${S.jf.maq}</h3><div class="muted sm">${cat.puntos.filter(p => p.estado === 'vigente').length} vigentes · revisión ${cat.rev || 0}${cat.upd ? ' · actualizado ' + dmy(cat.upd.slice(0, 10)) : ''}</div></div></div>`;
    const secs = [...new Set(cat.puntos.map(p => p.sec))]; let last = null;
    cat.puntos.forEach(p => {
      if (p.sec !== last) { last = p.sec; h += `<div class="row sp" style="margin-top:12px;padding:8px 10px;background:var(--navy-tint);border-radius:8px"><b>${esc(p.sec)}</b><button class="btn ghost sm" data-a="cdels" data-s="${secs.indexOf(p.sec)}">Eliminar sección</button></div>`; }
      const ret = p.estado === 'retirado';
      h += `<div style="padding:8px 0;border-top:1px solid var(--line)"><div class="row sp"><span><b>${esc(p.label)}</b></span>${pill(p.estado === 'vigente' ? 'ok' : p.estado === 'noaplica' ? 'warn' : 'bad', p.estado === 'vigente' ? 'Vigente' : p.estado === 'noaplica' ? 'No aplica' : 'Retirado')}</div>
      <div class="row" style="margin-top:6px;flex-wrap:wrap">${ret ? '' : `<button class="btn ghost sm" data-a="cest" data-k="${p.k}" data-v="vigente">Vigente</button><button class="btn ghost sm" data-a="cest" data-k="${p.k}" data-v="noaplica">No aplica</button><button class="btn ghost sm" data-a="cren" data-k="${p.k}">Renombrar</button><select class="in" style="width:auto;padding:4px 6px;font-size:12px" data-ctipo="${p.k}" aria-label="Tipo de campo">${TIPOS.map(x => `<option value="${x[0]}" ${(p.t || 'num') === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select><button class="btn ghost sm" data-a="cheb" data-k="${p.k}" title="Repetir este punto por cada hebra">Hebras</button>`}<button class="btn ghost sm" data-a="cmov" data-k="${p.k}" data-v="-1" aria-label="Subir" title="Subir">▲</button><button class="btn ghost sm" data-a="cmov" data-k="${p.k}" data-v="1" aria-label="Bajar" title="Bajar">▼</button><button class="btn ghost sm" style="color:var(--bad)" data-a="cdelp" data-k="${p.k}">Eliminar</button></div>${S.modal && S.modal.t === 'ren' && S.modal.k === p.k ? `<div class="row" style="margin-top:6px"><input class="in" id="rnom" value="${esc(p.label)}"><button class="btn sm" data-a="crenOk" data-k="${p.k}">Guardar</button></div>` : ''}</div>`;
    });
    h += `<div style="padding-top:10px;border-top:1px solid var(--line)"><h3>Agregar punto nuevo</h3><label class="f2" for="nsec">Sección</label><select class="in" id="nsec">${secs.map(s => `<option>${esc(s)}</option>`).join('')}</select><label class="f2" for="nlab">Nombre y unidad</label><input class="in" id="nlab" placeholder="Ej. Temp. zona 5 (°C)"><button class="btn full" style="margin-top:8px" data-a="cadd">${ic('plus')} Agregar punto</button></div></div>`;
  }
  if (S.jtab === 'ope') {
    const ops = (OPS || []); const mains = ops.filter(o => !o.alias);
    h += `<div class="card"><h3>Operadores</h3><div class="muted sm" style="margin:2px 0 8px">La lista se llena sola al registrarse. Aquí se fusionan los nombres duplicados.</div>${mains.map(o => `<div class="row sp" style="padding:8px 0;border-top:1px solid var(--line)"><span><b>${esc(o.name)}</b><br><span class="muted sm">${(o.recent || []).length} registros recientes${ops.filter(x => x.alias === o.name).length ? ' · fusionado con ' + ops.filter(x => x.alias === o.name).map(x => esc(x.name)).join(', ') : ''}</span></span><button class="btn ghost sm" style="color:var(--bad)" data-a="opdel" data-n="${esc(o.name)}">Eliminar</button></div>`).join('') || '<div class="muted sm">Aún no hay operadores.</div>'}</div>
    <div class="card"><h3>Fusionar duplicado</h3><label class="f2" for="fa">Nombre duplicado (se reemplaza)</label><select class="in" id="fa"><option value="">Elegir…</option>${mains.map(o => `<option>${esc(o.name)}</option>`).join('')}</select><label class="f2" for="fb">Nombre correcto (se conserva)</label><select class="in" id="fb"><option value="">Elegir…</option>${mains.map(o => `<option>${esc(o.name)}</option>`).join('')}</select><button class="btn full" style="margin-top:8px" data-a="fusion">Fusionar</button></div>`;
  }
  if (S.jtab === 'rend') { if (!S.jr) S.jr = { fecha: slotAt(now()).fecha, h: slotAt(now()).h, docs: null, open: null, hist: {} }; h += jRend(); }
  if (S.jtab === 'mat') h += matCard('Compuesto') + matCard('Reciclado') + matCard('Aditivo') + matCard('Pigmento') + matCard('Rechazado') + dupCard() + `<div class="card"><h3>Máquinas en instalación</h3><div class="muted sm" style="margin:2px 0 8px">No cuentan para el cumplimiento hasta que se quiten de aquí.</div><div class="row wrap">${MAQS.map(m => `<button class="chip" data-a="cinst" data-v="${m}" aria-pressed="${enInst(m)}">${m}</button>`).join('')}</div></div>`;
  if (S.jtab === 'aju') h += ajustesCard() + repCard();
  if (S.jtab === 'prodcat') h += rCfgCard() + gestHtml('prodcat');
  if (S.jtab === 'mot') h += gestHtml('mot');
  if (['pcorr', 'pcfg', 'pmot', 'pkeys', 'pres'].includes(S.jtab)) h += gestHtml(S.jtab);
  if (S.jtab === 'pin') h += `<div class="card"><h3>PIN y código de planta</h3><label class="f2" for="npin">Nuevo PIN (déjalo vacío para no cambiarlo)</label><input class="in" id="npin" type="password" inputmode="numeric"><label class="f2" for="ncod">Nuevo código de planta (vacío = no cambiar)</label><input class="in" id="ncod"><button class="btn full" style="margin-top:8px" data-a="ccred">Guardar</button></div>`;
  if (S.jtab === 'conx') h += `<div class="card"><h3>Conexión</h3><div class="muted sm" style="margin:2px 0 8px">Versión <b>${VERSION}</b> · Modo: <b>${store.mode === 'cloud' ? 'Firebase (compartido)' : 'DEMO (solo este celular)'}</b></div><button class="btn sec full" data-a="cprueba">Probar conexión</button><div id="pr" class="sm" style="margin-top:8px"></div></div>`;
  if (S.jtab === 'exr') h += `<div class="card"><h3>Respaldo del Reporte de rendimiento</h3><div class="muted sm" style="margin:2px 0 8px">Descarga los reportes de rendimiento y su configuración (semáforo, estándar, largos). Solo el jefe puede descargarlo.</div><button class="btn full" data-a="expresp" data-v="rend">${ic('dl')} Descargar respaldo</button><div id="rsmsg" class="sm" style="margin-top:8px"></div></div>`;
  if (S.jtab === 'exf') {
    const f = S.jf; h += `<div class="card"><h3>Exportar al Excel original${TQ('j-excel', 'Ayuda: exportar')}</h3><div class="muted sm" style="margin:2px 0 8px">Mismo diseño, colores y tabla que el libro actual, listo para auditoría y archivo.</div>
    <label class="f2" for="edia">Día (fecha del documento)</label><input class="in" id="edia" type="date" value="${f.fecha}"><button class="btn full" style="margin-top:8px" data-a="expdia">${ic('dl')} Exportar día (una hoja por máquina)</button></div>
    <div class="card"><label class="f2" style="margin-top:0" for="em">Máquina</label><select class="in" id="em">${MAQS.map(m => `<option ${m === f.maq ? 'selected' : ''}>${m}</option>`).join('')}</select><div class="row wrap"><div style="flex:1;min-width:130px"><label class="f2" for="ed">Desde</label><input class="in" id="ed" type="date" value="${f.desde}"></div><div style="flex:1;min-width:130px"><label class="f2" for="eh">Hasta</label><input class="in" id="eh" type="date" value="${f.hasta}"></div></div><button class="btn full" style="margin-top:8px" data-a="expmaq">${ic('dl')} Exportar máquina (rango de fechas)</button></div><div id="exmsg" class="sm"></div>`;
    h += `<div class="card"><h3>Respaldo de datos</h3><div class="muted sm" style="margin:2px 0 8px">Descarga un archivo con todas las propuestas, el catálogo, los registros y los operadores de Fichas de Parámetros. Sirve de respaldo y para revisar todo junto. No incluye el PIN ni el código de planta.</div><button class="btn full" data-a="expresp" data-v="fichas">${ic('dl')} Descargar respaldo de datos</button><div id="rsmsg" class="sm" style="margin-top:8px"></div></div>`;
  }
  return h + '</main>';
}
async function cargarJ() {
  const t = S.jtab; if (!S.jefe) return;
  try {
    if (t === 'cump') { const [regs, just] = await Promise.all([store.query('registros', [['fecha', '==', S.jf.fecha]]), store.query('justif', [['fecha', '==', S.jf.fecha]])]); await loadOps(); S.jdata = { tab: 'cump', regs, just }; }
    if (t === 'cat') { const maq = S.jf.maq; delete CATS[maq]; const [cat, props] = await Promise.all([getCatalogo(maq), store.query('propuestas', [['maq', '==', maq]])]); await loadOps(); S.jdata = { tab: 'cat', cat, props: props.filter(p => p.estado === 'pend') }; }
    if (t === 'pend') { const all = (await store.list('propuestas')).filter(p => p.estado === 'pend'); await loadOps(); S.jdata = { tab: 'pend', all }; }
    if (t === 'ope') await loadOps(true);
    if (['rcfg', 'prodcat', 'aju'].includes(t)) { await Promise.all([loadStd(), loadFicha()]); }
    if (['pcfg', 'pkeys', 'pcorr', 'pmot'].includes(t)) await gestEnter(t);
    if (t === 'mot') await loadFicha(true);
    if (t === 'rend') { if (!S.jr) S.jr = { fecha: slotAt(now()).fecha, h: slotAt(now()).h, docs: null, open: null, hist: {} }; return cargarRend(); }
  } catch (e) { toast('No se pudo cargar: ' + e.message); }
  paint();
}
async function saveCat(cat, maq) { cat.rev = (cat.rev || 0) + 1; cat.upd = iso(); cat.by = S.jefe.name; delete cat.base; CATS[maq] = cat; await store.set('catalogo', maq, cat); }


const RESP = { fichas: ['propuestas', 'catalogo', 'registros', 'operadores', 'justif', 'config'], rend: ['rendimiento', 'config'], prod: ['produccion', 'config'] };
const CFG_DE = { fichas: id => !['rend', 'estandar', 'largos', 'cp'].includes(id), rend: id => ['rend', 'estandar', 'largos'].includes(id), prod: id => id === 'cp' };
async function respaldo(tool) {
  tool = tool || 'fichas';
  const msg = $('#rsmsg'), say = t => { if (msg) msg.innerHTML = t; };
  try {
    say('Reuniendo datos…'); const out = { app: 'fichas-parametros', herramienta: tool, version: 1, generado: iso(), modo: store.mode, colecciones: {} };
    for (const c of RESP[tool]) {
      let rows = await store.list(c);
      if (c === 'config') rows = rows.filter(r => CFG_DE[tool](r.id)).map(r => { const x = { ...r }; delete x.pinHash; delete x.plantaHash; if (x.users) x.users = x.users.map(u => ({ ...u, hash: u.hash ? '(oculta)' : null })); return x; });
      out.colecciones[c] = rows; say('Reuniendo datos… ' + c + ' (' + rows.length + ')');
    }
    const n = Object.entries(out.colecciones).map(([k, v]) => k + ': ' + v.length).join(' · ');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' })); a.download = 'respaldo_' + ({ fichas: 'fichas', rend: 'rendimiento', prod: 'control_produccion' })[tool] + '_' + ymd(new Date()) + '.json'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    say(pill('ok', 'Listo', 'check') + ' Se descargó el respaldo (' + esc(n) + ')');
  } catch (e) { console.error(e); say(pill('bad', 'Error', 'alert') + ' ' + esc(e.message)); }
}

/* ----- exportar ----- */
function descargar(bytes, nombre) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
async function specDoc(maq, fecha, regsDoc) {
  const cat = await getCatalogo(maq), orig = CAT0[maq], regs = {}; regsDoc.forEach(r => regs[r.turno] = { ...r, operador: opName(r.operador), mpDetalle: matShow(r.mpDetalle || '') });
  let puntos = cat.puntos.map(p => ({ ...p }));
  const snap = {}; regsDoc.forEach(r => (r.puntos || []).forEach(p => snap[p.k] = p));
  const have = new Set(cat.puntos.map(p => p.k));
  if (regsDoc.some(r => r.estado !== 'stop')) {
    puntos = puntos.map(p => snap[p.k] ? { ...p, estado: 'vigente', label: snap[p.k].label } : (p.estado === 'noaplica' ? p : { ...p, estado: 'retirado' }));
    // puntos que existían cuando se registró y después se eliminaron: se muestran como se registraron, en su lugar de origen
    Object.values(snap).forEach(q => { if (have.has(q.k)) return; const o = orig.puntos.find(z => z.k === q.k), pt = { k: q.k, sec: q.sec, label: q.label, xl: o ? o.xl : '', row: o ? o.row : undefined, estado: 'vigente' };
      let pos = -1; if (o) puntos.forEach((p, ix) => { const po = orig.puntos.find(z => z.k === p.k); if (p.sec === q.sec && po && po.row < o.row) pos = ix; });
      if (pos < 0) { const f = puntos.findIndex(p => p.sec === q.sec); pos = f < 0 ? puntos.length - 1 : f - 1; }
      puntos.splice(pos + 1, 0, pt); });
  }
  const slots = {}; orig.puntos.forEach(p => { if (p.row) (slots[p.sec] = slots[p.sec] || []).push(p.row); });
  const removidas = orig.excl || [];
  return { src: orig.sheet, name: orig.sheet, fecha, regs, puntos, productos: PROD, removidas, slots };
}
async function exportar(modo) {
  const msg = $('#exmsg'); const say = t => { if (msg) msg.innerHTML = t; };
  try {
    say('Preparando el Excel…'); await loadOps();
    const plantilla = await (await fetch('plantilla.xlsx')).arrayBuffer(); let specs = [], nombre;
    if (modo === 'dia') {
      const f = $('#edia').value; if (!f) return say('Elige la fecha.');
      const regs = await store.query('registros', [['fecha', '==', f]]);
      for (const m of MAQS) specs.push(await specDoc(m, f, regs.filter(r => r.maq === m)));
      nombre = `FICHAS_PARAMETROS_EXTRUSION_${f}.xlsx`;
    } else {
      const m = $('#em').value, d = $('#ed').value, h = $('#eh').value; if (!d || !h || d > h) return say('Elige un rango de fechas válido.');
      const regs = await store.query('registros', [['__id', '>=', `${m}_${d}`], ['__id', '<=', `${m}_${h}_9`]]);
      const fechas = [...new Set(regs.map(r => r.fecha))].sort(); if (!fechas.length) return say('No hay registros de esa máquina en ese rango.');
      if (fechas.length > 90) return say('Son demasiados días para un solo libro; usa un rango más corto (máximo 90 días).');
      for (const f of fechas) { const s = await specDoc(m, f, regs.filter(r => r.fecha === f)); s.name = `${s.src} ${f.slice(8)}-${f.slice(5, 7)}-${f.slice(2, 4)}`; specs.push(s); }
      nombre = `FICHAS_${m}_${d}_a_${h}.xlsx`;
    }
    descargar(await construirLibro(plantilla, specs), nombre); say(pill('ok', 'Listo', 'check') + ' Se descargó ' + esc(nombre));
  } catch (e) { console.error(e); say(`<div class="err">No se pudo exportar: ${esc(e.message)}</div>`); }
}

/* ====================== Reporte de rendimiento ====================== */
const TQ = (id, l) => (window.Tutor ? window.Tutor.q(id, l) : '');
let STD = null, RCFG = { ...SEMAFORO0 }, LARGOS = {};
async function loadStd(force) {
  if (STD && !force) return;
  try { STD = { ...(await getJSON('estandar.json')), src: 'app' }; } catch (e) { STD = { std: {}, nom: {}, problemas: ['No se pudo cargar el estándar de la app'], v: '', filas: 0, src: 'app' }; }
  try { const o = await store.get('config', 'estandar'); if (o && o.txt) { const r = parseEstandar(o.txt); STD = { v: o.v || '', filas: r.filas, std: r.std, nom: r.nom, problemas: r.problemas, src: 'jefe' }; } } catch (e) { }
  try { const c = await store.get('config', 'rend'); if (c) RCFG = { ...SEMAFORO0, ...c }; } catch (e) { }
  try { const l = await store.get('config', 'largos'); LARGOS = (l && l.m) || {}; } catch (e) { }
}
const stdOf = (m, c) => (STD && STD.std[m] && STD.std[m][c]) || null;
const nomDe = c => PROD[c] || (STD && STD.nom && STD.nom[c]) || '';
/* ---------- catálogo único de productos + motivos (compartidos por todas las herramientas) ---------- */
let FICHA = {}, FOVER = {}, MOTL = null, FICHA_OK = false;
const motivos = () => (MOTL && MOTL.length ? MOTL : MOTIVOS_DEF);
async function loadFicha(force) {
  if (FICHA_OK && !force) return;
  try { FICHA = await getJSON('ficha.json'); } catch (e) { FICHA = {}; }
  try { const o = await store.get('config', 'fichaOver'); FOVER = (o && o.c) || {}; } catch (e) { FOVER = {}; }
  try { const m = await store.get('config', 'motivos'); MOTL = m && m.lista && m.lista.length ? m.lista : null; } catch (e) { }
  FICHA_OK = true;
}
const fichaOf = c => { const b = FICHA[c], o = FOVER[c]; return b || o ? { ...(b || {}), ...(o || {}), ...(o ? { edit: 1 } : {}) } : undefined; };
const fichaTodo = () => { const r = {}; new Set([...Object.keys(FICHA), ...Object.keys(FOVER)]).forEach(c => { r[c] = fichaOf(c); }); return r; };
const stdTiene = (m, c) => !!stdOf(m, c);
const uhOf = (m, c) => { const s = stdOf(m, c); if (!s) return null; const tp = tipoProd(m, nomDe(c)), u = stdUnidades(tp.tipo, tp.largo || LARGOS[c] || 0, s); return u && u.uh > 0 ? u.uh : null; };
const largoDe = (m, c) => { const tp = tipoProd(m, nomDe(c)); return tp.largo || LARGOS[c] || 0; };
const tipoDe = (m, c) => tipoProd(m, nomDe(c)).tipo;
const largoAuto = (m, c) => !!tipoProd(m, nomDe(c)).largo;
const saveLargo = async (c, l) => { l = Number(l); if (!(l > 0) || !c) return; LARGOS = { ...LARGOS, [c]: l }; try { await store.set('config', 'largos', { m: LARGOS, at: iso() }); } catch (e) { } };
const pesoOf = c => { const fi = fichaOf(c); if (fi && fi.pv > 0) return fi.pv; for (const m of Object.keys((STD && STD.std) || {})) { const s = STD.std[m][c]; if (s) return s[1]; } return 0; };
const saveMotivos = async l => { await store.set('config', 'motivos', { lista: l, at: iso(), por: S.jefe ? S.jefe.name : '' }); MOTL = l; };
const saveFichaOver = async (c, o) => { FOVER = { ...FOVER, [c]: o }; await store.set('config', 'fichaOver', { c: FOVER, at: iso() }); };
// Estándar según el material del reporte: las u/h estándar NO cambian; con reciclado cambia el peso esperado (y los kg/h derivados).
const stdR = f => { const s = stdOf(f.maq, f.codigo); if (!s || f.mat !== 'rec' || f.tipo === 'rollo') return s; const fi = fichaOf(f.codigo); if (!fi || !(fi.pr > 0)) return s; return [s[0] * 1000 / s[1] * fi.pr / 1000, fi.pr]; };
const semCls = x => x === 'v' ? 'ok' : x === 'a' ? 'warn' : x === 'r' ? 'bad' : 'mut';
const semTxt = x => x === 'v' ? 'En rango' : x === 'a' ? 'Atención' : x === 'r' ? 'Crítico' : '—';
const jorDe = f => f.esp ? 'E' : jornadaDe(f.h, f.fecha);
const rSlot = () => ({ fecha: docFecha(now(), S.ses.h), h: S.ses.h });
const PREVH = { M: 'N', T: 'M', N: 'T' };
function rBloque() { const cur = rSlot(), ph = PREVH[cur.h]; let pf = cur.fecha; if (cur.h === 'N') { const d = new Date(cur.fecha + 'T12:00:00'); d.setDate(d.getDate() - 1); pf = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); } return { cur, prev: { fecha: pf, h: ph } }; }
const rAjeno = () => slotAt(now()).h !== S.ses.h;
const minsTurno = () => Math.max(0, Math.floor((now() - slotStart(now())) / 60000));
function rFix(f) { const tp = tipoProd(f.maq, nomDe(f.codigo)); if (!f.tipoMan) f.tipo = tp.tipo; if (!f.largoMan) f.largo = tp.largo || LARGOS[f.codigo] || 0; f.lgAuto = !!tp.largo; }
const conMuestra = m => MUESTRA_MAQS.includes(m);
function rCalc(f) { return calcMaq({ maq: f.maq, tipo: f.tipo, largo: Number(f.largo) || 0, modo: f.modo, tmod: f.tmod, hebras: f.hebras, std: stdR(f) }); }
// Avisos de coherencia: hebras cuyo sobrepeso supera el límite (por defecto ±30 %) y la causa más probable.
function rHint(f, x) {
  const s = stdR(f); if (!s) return null; const r = calcHebra(f.tipo, Number(f.largo) || 0, x, s[1]); if (!r || r.sobre === null || Math.abs(r.sobre) <= (RCFG.guard || 30)) return null;
  const pw = s[1], P = toNum(x.p), L = Number(f.largo) || 0; let t = `Sobrepeso de ${fsgn(r.sobre, 0)} %: revisa el peso, el largo y el código del producto.`;
  if (f.tipo === 'rollo') { if (f.modo === 'c' && P / pw >= .6 && P / pw <= 1.6) t = 'El peso ingresado se parece al de 1 metro. Si pesaste un trozo, cambia a «Muestra».'; else if (L && r.peso / pw >= .7 * L && r.peso / pw <= 1.4 * L) t = f.modo === 's' ? 'El peso parece el del rollo completo, pero el estándar es por metro. Si pesaste el rollo entero, cambia a «Completo».' : 'El peso parece mayor al rollo completo. Revisa el largo del rollo.'; }
  else if (f.modo === 'c' && r.sobre < 0) t = 'El peso es muy bajo para una unidad completa. Si pesaste un trozo, cambia a «Muestra».';
  return t;
}
const rAnoms = f => f.hebras.map((x, i) => x.off ? null : rHint(f, { ...x, modo: f.modo, tmod: f.tmod })).filter(Boolean);
function rOk(f) { const c = rCalc(f); return !!nomDe(f.codigo) && c.ok && (f.tipo !== 'rollo' || Number(f.largo) > 0) && (f.modo !== 's' || f.tipo === 'rollo' || Number(f.largo) > 0) && (!rAnoms(f).length || f.conf); }
async function ensureRend() {
  S.unsub.forEach(u => u()); S.unsub = []; if (!S.ses) return; await Promise.all([loadStd(), loadOps()]);
  const { cur, prev } = rBloque(), fechas = [...new Set([cur.fecha, prev.fecha])], bk = {}; S.rdocs = [];
  fechas.forEach(fe => S.unsub.push(store.watch('rendimiento', [['fecha', '==', fe]], rows => { bk[fe] = rows; S.rdocs = Object.values(bk).flat(); if (S.view === 'rhoy') { S._keep = true; paint(); } })));
}
function rPill(d) {
  if (d.estado === 'det') return pill('mut', 'Detenida', 'pause');
  if (d.sinStd) return pill('dash', 'Sin estándar');
  return pill(semCls(d.sem), d.calc && d.calc.pct !== null ? Math.round(d.calc.pct) + ' %' : '—');
}
function rLine(d) {
  if (d.estado === 'det') return `${esc(d.motivo || '')} · ${esc(opName(d.operador))}`;
  const c = d.calc || {}; return `${esc(d.codigo)} · ${fmt(c.kh)} kg/h${c.sobre !== null && c.sobre !== undefined ? ` · sobrepeso ${fsgn(c.sobre)} %` : ''}${d.tarde ? ' · fuera de ventana' : ''}`;
}
function vRhoy() {
  const { cur, prev } = rBloque(), maqs = MAQS.filter(m => !enInst(m)), mins = minsTurno(), ajeno = rAjeno();
  const dd = (m, sl) => (S.rdocs || []).find(d => d.maq === m && d.fecha === sl.fecha && d.h === sl.h);
  const pc = maqs.filter(m => !dd(m, cur)).length, pp = maqs.filter(m => !dd(m, prev)).length, hechos = maqs.length - pc, pct = Math.round(hechos / maqs.length * 100);
  const okc = S.rok ? `<div class="ok-card pop"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l8 8 15-17"/></svg><div><b>${esc(S.rok)} reportada</b><div class="sm">Quedó guardada y el jefe ya la ve.</div></div><i class="cf c1"></i><i class="cf c2"></i><i class="cf c3"></i><i class="cf c4"></i><i class="cf c5"></i></div>` : '';
  const ban0 = ajeno ? (pc === 0 ? `<div class="banner ok">${ic('check')}<div><b>Horario ${cur.h} completo</b>Todas las líneas tienen su reporte.</div></div>` : `<div class="banner warn">${ic('clock')}<div><b>Estás en el horario ${cur.h}, distinto al actual</b>Faltan ${pc} línea${pc > 1 ? 's' : ''} por reportar en este horario.</div></div>`) : pc === 0 ? `<div class="banner ok">${ic('check')}<div><b>Reporte del horario ${cur.h} completo</b>Todas las líneas tienen su estado de inicio de turno.</div></div>`
    : mins > 60 ? `<div class="banner bad" role="alert">${ic('alert')}<div><b>No registrado: ${pc} línea${pc > 1 ? 's' : ''}</b>Pasaron ${mins} min desde el inicio del turno (la ventana es de 60 min). Regístralas ahora.</div></div>`
      : `<div class="banner warn" role="alert">${ic('clock')}<div><b>Faltan ${pc} líneas por reportar</b>Quedan ${60 - mins} min de la ventana de inicio de turno (horario ${cur.h}).</div></div>`;
  let h = bar('Reporte de rendimiento', `Documento ${dmy(rSlot().fecha)} · Turno ${S.ses.t} · ${S.ses.h}`, { back: 'panel', backIcon: 'grid', backLabel: 'Ir al Panel de Planta' }) + '<main>' + okc + ban0 +
    `<div class="card row sp"><span class="sm"><b>${esc(S.ses.n)}</b><br><span class="muted">Turno ${S.ses.t} · horario ${S.ses.h}</span></span><button class="btn sec sm" data-a="chg">Cambiar</button></div>` +
    `<div class="card"><div class="row sp"><h3>Avance del inicio de turno${TQ('l-rend', 'Ayuda: reporte de rendimiento')}</h3>${pill(pc ? 'warn' : 'ok', `${hechos} de ${maqs.length}`)}</div><div class="bar-track" style="margin-top:8px"><div class="bar-fill" style="width:${pct}%"></div></div>${pp ? `<div class="sm" style="margin-top:8px;color:var(--bad)"><b>Faltó en el horario ${prev.h}: ${pp} línea${pp > 1 ? 's' : ''}</b></div>` : ''}</div>`;
  NAVES.forEach(n => {
    const ms = n.ms.filter(m => !enInst(m)), d = ms.filter(m => dd(m, cur)).length;
    h += `<section class="nave"><h3><span>${n.n}</span><span class="muted sm">${d} de ${ms.length}</span></h3>`;
    ms.forEach(m => {
      const e = dd(m, cur);
      const p = e ? rPill(e) : pill('warn', 'Pendiente', 'clock'), line = e ? rLine(e) : (ajeno ? 'Sin reporte en este horario' : mins > 60 ? `<b style="color:var(--bad)">Pasaron ${mins} min · sin reporte</b>` : `Quedan ${60 - mins} min para reportar`);
      h += `<button class="mrow${e ? ' rdone' : ''}" data-r="open" data-m="${m}"><span class="mname">${m}</span><span class="mmid"><span class="sm" style="display:block">${line}</span></span>${p}</button>`;
    });
    h += '</section>';
  });
  return h + '</main>';
}
async function abrirRend(m) {
  S.busy = true; paint();
  try {
    await Promise.all([loadStd(), loadFicha()]); const sl = rSlot(), id = `${m}_${sl.fecha}_${sl.h}`;
    const [ex, hist] = await Promise.all([store.get('rendimiento', id), store.query('rendimiento', [['maq', '==', m]])]);
    const last = hist.filter(d => d.id !== id && d.codigo).sort((a, b) => (b.actualizado || '').localeCompare(a.actualizado || ''))[0];
    const hs = hebrasDe(m);
    const f = { id, maq: m, fecha: sl.fecha, h: sl.h, ex, mat: ex && ex.mat === 'rec' ? 'rec' : 'vir', estado: ex ? ex.estado : 'prod', motivo: ex ? ex.motivo || '' : '', obs: ex ? ex.obs || '' : '', codigo: ex ? ex.codigo || '' : '', sug: false,
      esp: !!ex && ex.jornada === 'E', tipo: ex ? ex.tipo : 'tubo', largo: ex ? ex.largo || 0 : 0, modo: ex && ex.modo ? ex.modo : 'c', tmod: ex && ex.tmod ? ex.tmod : 'm', conf: !!ex && !!ex.conf, largoMan: !!ex && !!ex.largo, tipoMan: !!ex && !!ex.tipoMan,
      hebras: hs.map((_, i) => ex && ex.hebras && ex.hebras[i] ? { t: String(ex.hebras[i].t ?? ''), p: String(ex.hebras[i].p ?? ''), lm: String(ex.hebras[i].lm ?? ''), off: !!ex.hebras[i].off } : { t: '', p: '', lm: '', off: false }), hist, ro: !!ex && opName(ex.operador) !== opName(S.ses.n) && !S.jefe };
    if (!ex) rFix(f); else f.lgAuto = !!tipoProd(f.maq, nomDe(f.codigo)).largo; S.rf = f; S.view = 'rreg';
  } catch (e) { toast('No se pudo abrir: ' + e.message); }
  S.busy = false; paint(); scrollTo(0, 0);
}
function rCodMsg(f) {
  const c = f.codigo; if (!c) return '<span class="muted">Digita el código del producto que está corriendo.</span>';
  const nom = nomDe(c); if (!nom) return c.length >= 5 ? pill('bad', 'No existe en la base de productos', 'alert') : '<span class="muted">Sigue digitando…</span>';
  return pill('ok', 'Existe', 'check') + ` <b>${esc(nom)}</b>${f.sug ? '<div class="muted sm" style="margin-top:4px">Mismo producto del último reporte de esta máquina. Cámbialo si hoy corre otro.</div>' : ''}`;
}
function matHtml(f) {
  const fi = fichaOf(f.codigo), pr = fi && fi.pr > 0 && f.tipo !== 'rollo';
  return `<div style="margin-top:10px"><div class="row sp"><b class="sm">Material de este reporte${TQ('r-mat', 'Ayuda: material')}</b></div><div class="seg" style="margin-top:6px" role="group" aria-label="Material"><button data-r="mat" data-v="vir" aria-pressed="${f.mat !== 'rec'}">Virgen / compuesto</button><button data-r="mat" data-v="rec" aria-pressed="${f.mat === 'rec'}">Reciclado</button></div>
  ${f.mat === 'rec' ? (pr ? `<div class="muted sm" style="margin-top:4px">Peso esperado con reciclado: <b>${fmt(fi.pr, 1)} g</b> (virgen: ${fmt(fi.pv || (stdOf(f.maq, f.codigo) || [0, 0])[1], 1)} g). Las unidades por hora estándar no cambian.</div>` : '<div class="muted sm" style="margin-top:4px">Este producto no tiene peso de reciclado en la ficha: se usa el peso estándar.</div>') : ''}</div>`;
}
function rStdHtml(f) {
  if (!nomDe(f.codigo)) return '';
  const s = stdR(f);
  if (!s) return `<div class="banner warn">${ic('alert')}<div><b>Este producto no tiene estándar en ${f.maq}</b>Puedes reportar igual (se calcula u/h y k/h). Se avisará al jefe para corregirlo.</div></div>`;
  const u = stdUnidades(f.tipo, Number(f.largo) || 0, s), n = hebrasDe(f.maq).length, jo = jorDe(f), rollo = f.tipo === 'rollo';
  const metas = JORNADAS.map(j => { const t = u.uh ? Math.round(u.uh * j[2]) : null; return `<div class="meta${j[0] === jo ? ' on' : ''}"><span>${j[1]} · ${hrsLabel(j[2])} h</span><b>${t === null ? '—' : fmt(t, 0) + ' ' + (rollo ? 'rollos' : 'u')}</b></div>`; }).join('');
  return `<div class="card stdc"><div class="row sp"><h3>Estándar de esta línea</h3>${pill('mut', f.tipo === 'rollo' ? 'Rollo' : f.tipo === 'tira' ? 'Tira' : 'Tubo')}</div>
  <div class="stdbig"><b>${fmt(u.uh, 1)}</b><span>${rollo ? 'rollos/h' : 'u/h'}</span>${rollo ? `<b style="margin-left:14px">${fmt(u.mh, 0)}</b><span>m/h</span>` : ''}</div>
  <div class="sm muted">${fmt(u.kh, 0)} kg/h · peso estándar ${fmt(u.pw, 1)} g${rollo ? ' por metro' : ''}${n > 1 ? ` · por hebra ≈ ${fmt(u.uh ? u.uh / n : null, 1)} ${rollo ? 'r/h' : 'u/h'} (${n} hebras)` : ''}</div>
  ${matHtml(f)}
  <div class="metas-t">Meta según jornada <span>(unidades por turno)</span></div><div class="metas">${metas}</div>
  <div class="row" style="margin-top:8px"><button class="chip" data-r="esp" aria-pressed="${!!f.esp}">Turno especial (12 h)</button><span class="sm muted">${f.h === 'M' && jo === 'S' ? 'Sábado: se usa 5,5 h' : 'Meta resaltada = tu jornada'}</span></div></div>`;
}
const RING = 2 * Math.PI * 44;
const gauge = (pct, sem) => { const has = pct !== null && pct !== undefined, v = has ? Math.max(0, Math.min(pct, 100)) : 0; return `<div class="gauge g-${sem || 'n'}${has && pct > 100 ? ' over' : ''}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="gb" cx="60" cy="60" r="44"/><circle class="gf" cx="60" cy="60" r="44" transform="rotate(-90 60 60)" style="stroke-dasharray:${RING.toFixed(1)};stroke-dashoffset:${(RING * (1 - v / 100)).toFixed(1)}"/></svg><div class="gv"><b>${has ? Math.round(pct) + ' %' : '—'}</b><span>del estándar</span></div></div>`; };
function rHebraRes(f, i) {
  const x = f.hebras[i]; if (x.off) return '<span class="muted">No produce: no suma al total.</span>';
  const s = stdR(f), r = calcHebra(f.tipo, Number(f.largo) || 0, { ...x, modo: f.modo, tmod: f.tmod }, s ? s[1] : 0);
  if (!r) return '<span class="muted">Escribe tiempo y peso para ver el resultado.</span>';
  const so = r.sobre === null ? '' : ` · <b style="color:var(--${Math.abs(r.sobre) <= RCFG.sobre ? 'ok' : Math.abs(r.sobre) <= RCFG.sobreRojo ? 'warn' : 'bad'})">sobrepeso ${fsgn(r.sobre)} %</b>`;
  const pr = f.modo === 's' ? `<div class="sm muted">Peso real calculado: <b>${f.tipo === 'rollo' ? fmt(r.peso, 1) + ' g/m · ' + fmt(r.pesoU / 1000, 2) + ' kg el rollo' : fmt(r.peso, 0) + ' g · ' + fmt(r.peso / 1000, 2) + ' kg'}</b></div>` : '';
  return (f.tipo === 'rollo' ? `<b>${fmt(r.rh, 2)}</b> r/h · ${fmt(r.mh, 0)} m/h · ${fmt(r.kh, 1)} kg/h${so}` : `<b>${fmt(r.uh, 1)}</b> u/h · ${fmt(r.kh, 1)} kg/h${so}`) + pr + (f.modo === 's' && f.tipo !== 'rollo' && r.teq ? `<div class="sm muted">Tiempo por unidad equivalente: <b>${fmt(r.teq, 1)} s</b></div>` : '');
}
function rResHtml(f) {
  const c = rCalc(f), s = stdR(f), sem = semaforo(c, RCFG), u = s ? stdUnidades(f.tipo, Number(f.largo) || 0, s) : null, rollo = f.tipo === 'rollo';
  if (!c.nAct) return `<div class="card"><h3>Resultado de la línea</h3><div class="muted sm">Aparece aquí apenas llenes tiempo y peso.</div></div>`;
  const an = rAnoms(f), anH = an.length ? `<div class="banner bad" role="alert">${ic('alert')}<div><b>Revisa esta medición${TQ('l-aviso', 'Ayuda: por qué pide confirmar')}</b>${esc(an[0])}<div style="margin-top:8px"><button class="chip" data-r="conf" aria-pressed="${!!f.conf}">Confirmo que la medición es correcta</button></div></div></div>` : '';
  const msg = !s ? 'Sin estándar: se registra pero no se evalúa.' : sem.all === 'v' ? (c.pct !== null && c.pct > 130 ? `Rendimiento ${Math.round(c.pct)} %: muy sobre el estándar. Confirma el tiempo, el código del producto y el número de hebras.` : 'Línea dentro del estándar.') : [c.pct !== null && sem.r !== 'v' ? `Rendimiento ${sem.r === 'r' ? 'bajo' : 'algo bajo'} el estándar (${Math.round(c.pct)} %).` : '', c.sobre !== null && sem.s !== 'v' ? (c.sobre > 0 ? `Sobrepeso de ${fsgn(c.sobre)} %: producto más pesado que el estándar.` : `Peso bajo el estándar (${fsgn(c.sobre)} %).`) : ''].filter(Boolean).join(' ');
  return `<div class="card res res-${sem.all || 'n'}"><div class="row sp"><h3>Resultado de la línea${TQ('l-semaforo', 'Ayuda: leer el semáforo')}</h3>${s ? pill(semCls(sem.all), semTxt(sem.all)) : pill('dash', 'Sin estándar')}</div>
  <div class="resgrid">${gauge(c.pct, sem.all || 'n')}<div class="resnum"><div><span>${rollo ? 'Rollos/h' : 'Unidades/h'}</span><b>${fmt(rollo ? c.rh : c.uh, 1)}</b>${u && u.uh ? `<small>est. ${fmt(u.uh, 1)}</small>` : ''}</div><div><span>Kilos/h</span><b>${fmt(c.kh, 1)}</b>${s ? `<small>est. ${fmt(s[0], 0)}</small>` : ''}</div>${rollo ? `<div><span>Metros/h</span><b>${fmt(c.mh, 0)}</b>${u ? `<small>est. ${fmt(u.mh, 0)}</small>` : ''}</div>` : ''}<div><span>Sobrepeso</span><b>${fsgn(c.sobre)} %</b>${c.n > 1 && c.sobreMax !== null ? `<small>peor hebra ${fsgn(c.sobreMax)} %</small>` : ''}</div></div></div>
  ${anH}<div class="sm" style="margin-top:8px">${esc(msg)}</div>${c.falta ? `<div class="sm muted">Faltan datos de ${c.falta} hebra${c.falta > 1 ? 's' : ''} (o márcalas «No produce»).</div>` : ''}</div>`;
}
function vRreg() {
  const f = S.rf, ro = f.ro ? 'disabled' : '', hs = hebrasDe(f.maq), rollo = f.tipo === 'rollo';
  let h = bar('Reporte de rendimiento', `${f.maq} · documento ${dmy(f.fecha)} · horario ${f.h}`, { back: 'rback', backLabel: 'Volver al tablero' }) + '<main>';
  if (f.ex) h += `<div class="note">Ya existe un reporte de ${esc(opName(f.ex.operador))}. ${f.ro ? 'Solo su autor o un jefe puede corregirlo.' : 'Estás corrigiendo ese reporte; queda anotado quién y cuándo.'}</div>`;
  h += `<div class="card"><label class="f2" style="margin-top:0" for="rcod">Código de producto</label><input class="in" id="rcod" data-ri="cod" inputmode="numeric" autocomplete="off" ${ro} value="${esc(f.codigo)}"><div id="rcodmsg" style="margin-top:6px">${rCodMsg(f)}</div></div>`;
  h += `<div class="seg" role="group" aria-label="Estado de la línea"><button data-r="est" data-v="prod" ${ro} aria-pressed="${f.estado === 'prod'}">Produciendo</button><button data-r="est" data-v="det" ${ro} aria-pressed="${f.estado === 'det'}">Detenida</button></div>`;
  if (f.estado === 'det') {
    return h + `<div class="card"><h3>Motivo de la detención</h3><div class="sel-list">${motivos().map(m => `<button class="mrow" ${ro} data-r="mot" data-v="${esc(m)}" aria-pressed="${f.motivo === m}" style="${f.motivo === m ? 'border-color:var(--accent);background:var(--navy-tint)' : ''}"><span class="mmid"><b>${esc(m)}</b></span>${f.motivo === m ? pill('ok', '', 'check') : ''}</button>`).join('')}</div></div><button class="btn full" data-r="save" ${ro} ${f.motivo ? '' : 'disabled style="opacity:.5"'}>Guardar estado de la línea</button></main>`;
  }
  h += `<div id="rstd">${rStdHtml(f)}</div>`;
  const cr = CON_ROLLOS.includes(f.maq), cm = conMuestra(f.maq), sol = ROLLO_SOLO.includes(f.maq), muestra = cm && f.modo === 's', needL = rollo || muestra;
  if (cr || cm || sol) {
    h += `<div class="card"><h3>Cómo mediste${TQ('l-muestra', 'Ayuda: medir por muestra')}</h3>`;
    if (cr) h += `<label class="f2" style="margin-top:4px">Tipo de producto</label><div class="seg" role="group"><button data-r="tipo" data-v="rollo" ${ro} aria-pressed="${rollo}">Rollo</button><button data-r="tipo" data-v="tira" ${ro} aria-pressed="${!rollo}">Tira / tubo</button></div>`;
    if (cm) h += `<label class="f2">Peso medido con</label><div class="seg" role="group"><button data-r="modo" data-v="c" ${ro} aria-pressed="${f.modo === 'c'}">${rollo ? 'Rollo completo' : 'Unidad completa'}</button><button data-r="modo" data-v="s" ${ro} aria-pressed="${f.modo === 's'}">Muestra</button></div>${muestra ? `<div class="sm muted" style="margin-top:4px">${rollo ? 'Pesa un trozo y mide su largo real. Peso real = peso de la muestra × largo nominal ÷ largo de la muestra.' : 'Cronometra solo lo que tarda en salir la muestra, y pésala y mídela. La app lo escala al largo completo: tiempo por unidad = tiempo de la muestra × largo nominal ÷ largo de la muestra.'}</div>` : ''}`;
    if (rollo) h += `<label class="f2">Tiempo medido</label><div class="seg" role="group"><button data-r="tmod" data-v="m" ${ro} aria-pressed="${f.tmod === 'm'}">De 1 metro</button><button data-r="tmod" data-v="r" ${ro} aria-pressed="${f.tmod === 'r'}">Del rollo completo</button></div>`;
    if (needL) h += `<label class="f2" for="rlargo">${rollo ? 'Largo total del rollo (m)' : 'Largo nominal del producto (m)'}</label><input class="in" id="rlargo" data-ri="largo" inputmode="decimal" ${ro} value="${f.largo || ''}" placeholder="Ej. ${rollo ? 100 : 6}">
    <div class="sm muted" id="rlgmsg" style="margin-top:4px">${f.lgAuto ? 'Tomado del nombre del producto.' : f.largo ? 'Recordado de un reporte anterior; corrígelo si cambió.' : 'El nombre del producto no trae el largo; digítalo' + (rollo && f.maq === 'E120' ? ' o elige uno:' : '.')}</div>${rollo && f.maq === 'E120' ? `<div class="row" style="margin-top:6px">${[100, 120].map(n => `<button class="chip" data-r="lg" data-v="${n}" ${ro} aria-pressed="${Number(f.largo) === n}">${n} m</button>`).join('')}</div>` : ''}`;
    h += '</div>';
  }
  hs.forEach((nm, i) => { const x = f.hebras[i];
    h += `<div class="card hb" id="hb_${i}"><div class="row sp"><h3>${hs.length > 1 ? 'Hebra ' + esc(nm) : 'Medición'}</h3>${hs.length > 1 ? `<button class="chip" data-r="off" data-i="${i}" ${ro} aria-pressed="${!!x.off}">No produce</button>` : ''}</div>`;
    if (!x.off) { const ex0 = stdR(f), pw = ex0 ? ex0[1] : 0, L = Number(f.largo) || 0;
      const esp = rEsp(f);
      h += `<div class="row" style="gap:10px;align-items:flex-start"><div style="flex:1"><label class="f2" style="margin-top:6px" for="rt_${i}">${rollo ? (f.tmod === 'r' ? 'Tiempo del rollo (s)' : 'Tiempo de 1 metro (s)') : muestra ? 'Tiempo de la muestra (s)' : 'Tiempo por unidad (s)'}</label><input class="in rin" id="rt_${i}" data-ri="t" data-i="${i}" inputmode="decimal" ${ro} value="${esc(x.t)}" placeholder="s"></div>
      <div style="flex:1"><label class="f2" style="margin-top:6px" for="rp_${i}">${muestra ? 'Peso de la muestra (g)' : rollo ? 'Peso del rollo (g)' : 'Peso real (g)'}</label><input class="in rin" id="rp_${i}" data-ri="p" data-i="${i}" inputmode="decimal" ${ro} value="${esc(x.p)}" placeholder="g"></div></div>
      ${muestra ? `<label class="f2" style="margin-top:8px" for="rl_${i}">Largo de la muestra (mm)</label><input class="in rin" id="rl_${i}" data-ri="lm" data-i="${i}" inputmode="decimal" ${ro} value="${esc(x.lm)}" placeholder="mm">` : ''}
      <div class="hint" data-esp ${esp ? '' : 'hidden'}>${esc(esp)}</div>`; }
    h += `<div class="hres" id="hr_${i}">${rHebraRes(f, i)}</div></div>`; });
  h += `<div id="rres">${rResHtml(f)}</div><div class="card"><label class="f2" style="margin-top:0" for="robs">Observaciones</label><textarea class="in" id="robs" data-ri="obs" ${ro} placeholder="Opcional">${esc(f.obs)}</textarea></div>`;
  const c = rCalc(f); h += `<div class="sticky"><div class="card row sp savebar"><span id="rtot"><b>${c.nAct}</b> de ${c.n} hebras</span><button class="btn" id="rsave" data-r="save" ${ro} ${rOk(f) ? '' : 'disabled style="opacity:.5"'}>Guardar reporte</button></div></div></main>`;
  return h;
}
function rEsp(f) {
  const ex0 = stdR(f), pw = ex0 ? ex0[1] : 0, L = Number(f.largo) || 0, rollo = f.tipo === 'rollo', muestra = conMuestra(f.maq) && f.modo === 's';
  return !pw ? '' : rollo ? (muestra ? `Esperado ≈ ${fmt(pw, 0)} g por cada metro de la muestra` : `Esperado ≈ ${fmt(pw * L, 0)} g el rollo completo (${fmt(pw, 0)} g/m × ${L || '?'} m)`) : (muestra ? `Esperado ≈ ${fmt(pw / (L || 1) / 1000 * 1000, 0)} g por cada metro de la muestra` : `Esperado ≈ ${fmt(pw, 0)} g por unidad`);
}
function updR() {
  const f = S.rf; if (!f || S.view !== 'rreg' || f.estado !== 'prod') return; const c = rCalc(f);
  { const t = rEsp(f); document.querySelectorAll('[data-esp]').forEach(e => { e.textContent = t; e.hidden = !t; }); }
  hebrasDe(f.maq).forEach((_, i) => { const e = $('#hr_' + i); if (e) e.innerHTML = rHebraRes(f, i); });
  const r = $('#rres'); if (r) { const old = r.querySelector('.gf'), from = old ? old.style.strokeDashoffset : RING.toFixed(1); r.innerHTML = rResHtml(f); const nw = r.querySelector('.gf'); if (nw) { const to = nw.style.strokeDashoffset; nw.style.strokeDashoffset = from; void nw.getBoundingClientRect(); nw.style.strokeDashoffset = to; } } const sd = $('#rstd'); if (sd && S._rstd) sd.innerHTML = rStdHtml(f); S._rstd = false;
  const t = $('#rtot'); if (t) t.innerHTML = `<b>${c.nAct}</b> de ${c.n} hebras`; const b = $('#rsave'); if (b) { b.disabled = !rOk(f); b.style.opacity = rOk(f) ? 1 : .5; }
}
async function guardarRend() {
  const f = S.rf; if (f.estado === 'prod' && !rOk(f)) return toast('Faltan datos por completar'); if (f.estado === 'det' && !f.motivo) return toast('Elige el motivo');
  const s = stdR(f), jo = jorDe(f), u = s ? stdUnidades(f.tipo, Number(f.largo) || 0, s) : null, c = f.estado === 'prod' ? rCalc(f) : null, sem = c ? semaforo(c, RCFG) : { all: null, r: null, s: null }, ex = f.ex, mins = minsTurno();
  const doc = { maq: f.maq, nave: NAVES.find(n => n.ms.includes(f.maq)).n, fecha: f.fecha, h: f.h, turno: S.ses.t, operador: S.ses.n, estado: f.estado, motivo: f.estado === 'det' ? f.motivo : '', obs: f.obs || '', codigo: f.codigo, nombre: nomDe(f.codigo),
    jornada: jo, horas: HORAS[jo], tipo: f.tipo, tipoMan: !!f.tipoMan, largo: Number(f.largo) || 0, modo: conMuestra(f.maq) ? f.modo : 'c', tmod: f.tipo === 'rollo' ? f.tmod : 'm', anom: f.estado === 'prod' && rAnoms(f).length > 0, conf: !!f.conf, mat: f.mat === 'rec' ? 'rec' : 'vir',
    hebras: f.estado === 'prod' ? f.hebras.map(x => ({ t: normNum(x.t), p: normNum(x.p), lm: normNum(x.lm), off: !!x.off })) : [],
    calc: c ? { uh: c.uh, rh: c.rh, mh: c.mh, kh: c.kh, sobre: c.sobre, sobreMax: c.sobreMax, pct: c.pct, n: c.n, nAct: c.nAct } : null,
    std: s ? { kh: s[0], pw: s[1], uh: u ? u.uh : null, mh: u ? u.mh : null, meta: u && u.uh ? u.uh * HORAS[jo] : null } : null, sinStd: f.estado === 'prod' && !s,
    sem: sem.all, semR: sem.r, semS: sem.s, min: ex ? ex.min : mins, tarde: ex ? !!ex.tarde : mins > 60, creado: ex ? ex.creado : iso(), actualizado: iso() };
  if (ex && opName(ex.operador) !== opName(S.ses.n)) doc.corrigio = S.ses.n;
  let r; try { r = await guardar(store.set('rendimiento', f.id, JSON.parse(JSON.stringify(doc)))); } catch (e) { return toast('No se pudo guardar: ' + (e && e.message || e)); }
  if (f.estado === 'prod' && Number(f.largo) > 0 && !tipoProd(f.maq, nomDe(f.codigo)).largo && LARGOS[f.codigo] !== Number(f.largo)) { LARGOS = { ...LARGOS, [f.codigo]: Number(f.largo) }; store.set('config', 'largos', { m: LARGOS, at: iso() }).catch(() => { }); }
  toast(r === 'ok' ? 'Reporte guardado' : 'Guardado en el celular · se enviará cuando haya señal');
  S.rok = f.maq; clearTimeout(S._rokT); S._rokT = setTimeout(() => { S.rok = null; if (S.view === 'rhoy') { S._keep = true; paint(); } }, 4500);
  S.rf = null; go('rhoy');
}
/* ----- tablero del jefe, por nave ----- */
async function cargarRend() {
  const j = S.jr; try { await Promise.all([loadStd(), loadOps()]); j.docs = await store.query('rendimiento', [['fecha', '==', j.fecha]]); } catch (e) { toast('No se pudo cargar: ' + e.message); j.docs = []; } paint();
}
const SEVR = { r: 0, a: 1, v: 2, null: 3 };
function jRend() {
  const j = S.jr, docs = (j.docs || []).filter(d => d.h === j.h);
  let h = `<div class="card"><div class="row wrap"><div style="flex:1;min-width:130px"><label class="f2" style="margin-top:0" for="rjf">Documento (fecha)</label><input class="in" id="rjf" type="date" value="${j.fecha}"></div></div><div class="seg" role="group" aria-label="Horario" style="margin-top:8px">${['N', 'M', 'T'].map(x => `<button data-r="jh" data-v="${x}" aria-pressed="${j.h === x}">${x}</button>`).join('')}</div></div>`;
  if (!j.docs) return h + '<div class="note">Cargando…</div>';
  const maqs = MAQS.filter(m => !enInst(m)), by = m => docs.find(d => d.maq === m);
  const cnt = { v: 0, a: 0, r: 0, det: 0, sin: 0, nr: 0, tarde: 0 };
  maqs.forEach(m => { const d = by(m); if (!d) cnt.nr++; else if (d.estado === 'det') cnt.det++; else { if (d.sinStd) cnt.sin++; else cnt[d.sem || 'v']++; if (d.tarde) cnt.tarde++; } });
  h += `<div class="card"><h3>Resumen de la planta</h3><div class="kpis"><div class="kpi k-r"><b>${cnt.r}</b><span>Críticas</span></div><div class="kpi k-a"><b>${cnt.a}</b><span>Atención</span></div><div class="kpi k-v"><b>${cnt.v}</b><span>En rango</span></div><div class="kpi k-d"><b>${cnt.det}</b><span>Detenidas</span></div><div class="kpi k-n"><b>${cnt.nr}</b><span>Sin reporte</span></div></div></div>`;
  const sinStd = docs.filter(d => d.sinStd);
  if (sinStd.length) h += `<div class="banner warn">${ic('alert')}<div><b>Productos sin estándar</b>${sinStd.map(d => `${d.maq}: código ${esc(d.codigo)} (${esc(d.nombre || '')})`).join('<br>')}<div class="sm" style="margin-top:4px;font-weight:600">Corrígelos en el Excel de estándares y actualiza en Ajustes.</div></div></div>`;
  NAVES.forEach(n => {
    const ms = n.ms.filter(m => !enInst(m)), ds = ms.map(by), hechos = ds.filter(Boolean).length, ontime = ds.filter(d => d && !d.tarde).length;
    const rojo = ds.filter(d => d && d.sem === 'r').length, amar = ds.filter(d => d && d.sem === 'a').length, ver = ds.filter(d => d && d.estado === 'prod' && d.sem === 'v').length;
    h += `<section class="nave"><h3><span>${n.n}</span><span class="muted sm">${ontime} a tiempo · ${hechos} de ${ms.length} reportadas</span></h3><div class="row wrap" style="gap:6px">${ver ? pill('ok', ver + ' en rango') : ''}${amar ? pill('warn', amar + ' atención') : ''}${rojo ? pill('bad', rojo + ' críticas') : ''}${hechos < ms.length ? pill('dash', (ms.length - hechos) + ' sin reporte') : ''}</div>`;
    [...ms].sort((a, b) => { const x = by(a), y = by(b), s = d => !d ? 1.5 : d.estado === 'det' ? 2.5 : d.sinStd ? 1.2 : (SEVR[d.sem] ?? 3); return s(x) - s(y); }).forEach(m => {
      const d = by(m), op = j.open === m;
      if (!d) { h += `<div class="mrow ro"><span class="mname">${m}</span><span class="mmid"><span class="sm" style="display:block">Sin reporte en este horario</span></span>${pill('warn', 'Sin reporte', 'clock')}</div>`; return; }
      h += `<div class="rc rc-${d.estado === 'det' ? 'd' : d.sinStd ? 'n' : d.sem || 'n'}${op ? ' open' : ''}"><button class="mrow" data-r="jopen" data-m="${m}" aria-expanded="${op}"><span class="mname">${m}</span><span class="mmid"><span class="sm" style="display:block">${rLine(d)}</span>${d.estado === 'prod' && d.calc && d.calc.pct !== null ? `<span class="mini"><i style="width:${Math.min(100, d.calc.pct)}%"></i></span>` : ''}</span>${rPill(d)}</button>`;
      if (op) h += rDetalle(d, j);
      h += '</div>';
    });
    h += '</section>';
  });
  return h;
}
function rDetalle(d, j) {
  if (d.estado === 'det') return `<div class="rdet"><div class="sm"><b>Detenida:</b> ${esc(d.motivo)}${d.obs ? ' · ' + esc(d.obs) : ''}</div><div class="sm muted">${esc(opName(d.operador))} · ${hhmm(d.actualizado)}</div></div>`;
  const c = d.calc || {}, s = d.std, rollo = d.tipo === 'rollo', hs = hebrasDe(d.maq);
  let h = `<div class="rdet"><div class="sm"><b>${esc(d.nombre || d.codigo)}</b> · código ${esc(d.codigo)}</div><div class="sm muted">${esc(opName(d.operador))} · ${hhmm(d.actualizado)} · a los ${d.min} min del turno${d.tarde ? ' (fuera de ventana)' : ''} · jornada ${hrsLabel(d.horas)} h</div><div class="sm muted">Medición: ${d.modo === 's' ? 'muestra (peso × largo nominal ÷ largo de la muestra)' : d.tipo === 'rollo' ? 'rollo completo' : 'unidad completa'}${d.tipo === 'rollo' ? ' · tiempo ' + (d.tmod === 'r' ? 'del rollo completo' : 'de 1 metro') : ''}</div>${d.anom ? `<div class="sm" style="color:var(--bad)"><b>Medición fuera de lo esperado${d.conf ? ' · confirmada por el operador' : ''}.</b> Revísala.</div>` : ''}<div class="row" style="margin-top:6px"><button class="btn sec sm" data-r="jdel" data-id="${esc(d.id)}">Eliminar reporte</button></div>
  <table class="jt"><tr><th></th><th>Real</th><th>Estándar</th></tr><tr><td>${rollo ? 'Rollos/h' : 'Unidades/h'}</td><td>${fmt(rollo ? c.rh : c.uh, 1)}</td><td>${s ? fmt(s.uh, 1) : '—'}</td></tr>${rollo ? `<tr><td>Metros/h</td><td>${fmt(c.mh, 0)}</td><td>${s ? fmt(s.mh, 0) : '—'}</td></tr>` : ''}<tr><td>Kilos/h</td><td>${fmt(c.kh, 1)}</td><td>${s ? fmt(s.kh, 0) : '—'}</td></tr><tr><td>% rendimiento</td><td colspan="2">${c.pct !== null && c.pct !== undefined ? fmt(c.pct, 0) + ' %' : '—'}</td></tr><tr><td>Sobrepeso (promedio)</td><td colspan="2">${fsgn(c.sobre)} %${c.n > 1 && c.sobreMax !== null ? ` · peor hebra ${fsgn(c.sobreMax)} %` : ''}</td></tr>${s && s.meta ? `<tr><td>Meta del turno</td><td colspan="2">${fmt(s.meta, 0)} ${rollo ? 'rollos' : 'u'}</td></tr>` : ''}</table>`;
  if (hs.length > 1) h += `<div class="sm" style="margin-top:6px"><b>Por hebra:</b> ` + d.hebras.map((x, i) => { if (x.off) return `${esc(hs[i])}: no produce`; const leg = !d.modo && d.tipo === 'rollo' && d.base === 'm', r = calcHebra(d.tipo, d.largo, { t: x.t, p: x.p, lm: leg ? 1000 : x.lm, modo: leg ? 's' : d.modo, tmod: d.tmod }, s ? s.pw : 0); return r ? `${esc(hs[i])}: ${fmt(r.uh, 1)} ${rollo ? 'r/h' : 'u/h'}${r.sobre !== null ? ' · ' + fsgn(r.sobre) + ' %' : ''}` : esc(hs[i]) + ': —'; }).join(' · ') + '</div>';
  const hist = (j.hist[d.maq] || []).filter(x => x.estado === 'prod' && x.calc && x.calc.pct !== null && x.id !== d.id).sort((a, b) => (b.fecha + b.h).localeCompare(a.fecha + a.h)).slice(0, 7).reverse();
  if (hist.length) h += `<div class="sm" style="margin-top:8px"><b>Últimos reportes de ${d.maq}</b></div><div class="hist">${hist.map(x => `<div class="hb2 hb-${x.sem || 'n'}" title="${dmy(x.fecha)} ${x.h}"><i style="height:${Math.min(100, Math.round(x.calc.pct)) * 0.5 + 6}px"></i><b>${Math.round(x.calc.pct)}</b><span>${x.fecha.slice(8)}/${x.fecha.slice(5, 7)} ${x.h}</span></div>`).join('')}</div>`;
  return h + '</div>';
}
function rCfgCard() {
  const e = STD || { std: {}, problemas: [], v: '', filas: 0 }, nProd = new Set(Object.values(e.std).flatMap(m => Object.keys(m))).size;
  return `<div class="card"><h3>Reporte de rendimiento · estándar y semáforo</h3>
  <div class="muted sm" style="margin:2px 0 8px">Estándar cargado: <b>${nProd}</b> productos · fuente: <b>${e.src === 'jefe' ? 'pegado por el jefe' : 'incluido en la app'}</b>${e.v ? ' · versión ' + esc(e.v) : ''}.</div>
  ${(e.problemas || []).length ? `<details><summary class="sm"><b>${e.problemas.length} aviso${e.problemas.length > 1 ? 's' : ''} del estándar</b> (para corregir en el Excel)</summary><div class="sm" style="margin-top:6px;max-height:200px;overflow:auto">${e.problemas.map(p => esc(p)).join('<br>')}</div></details>` : ''}
  <label class="f2" for="stdtxt">Actualizar estándar: copia desde el Excel (hoja «STD Extrusión», columnas A a E con el encabezado) y pega aquí</label><textarea class="in" id="stdtxt" rows="3" placeholder="ItemCode  Maq  StdValue  SWeight1  ItemName…"></textarea><div id="stdmsg" class="sm" style="margin-top:4px"></div><button class="btn sec full" data-r="stdset" style="margin-top:6px">Revisar estándar antes de aplicar</button>
  <label class="f2">Semáforo (puedes ajustarlo)</label><div class="row wrap" style="gap:8px">${[['verde', 'Verde desde (%)'], ['amarillo', 'Amarillo desde (%)'], ['sobre', 'Sobrepeso verde ±(%)'], ['sobreRojo', 'Sobrepeso rojo desde ±(%)'], ['guard', 'Pedir confirmar sobre ±(%)']].map(([k, l]) => `<div style="flex:1;min-width:120px"><label class="sm muted" for="sm_${k}">${l}</label><input class="in" id="sm_${k}" inputmode="decimal" value="${RCFG[k]}"></div>`).join('')}</div><button class="btn sec full" data-r="semset" style="margin-top:8px">Guardar semáforo</button></div>`;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-r]'); if (!b) return; const a = b.dataset.r, v = b.dataset.v, f = S.rf;
  try {
    if (a === 'open') return abrirRend(b.dataset.m);
    if (a === 'est' && f) { f.estado = v; return paint(); }
    if (a === 'mot' && f) { f.motivo = v; return paint(); }
    if (a === 'esp' && f) { f.esp = !f.esp; S._rstd = true; return paint(); }
    if (a === 'mat' && f) { f.mat = v; f.conf = false; S._rstd = true; return paint(); }
    if (a === 'tipo' && f) { f.tipo = v; f.tipoMan = true; if (!Number(f.largo) || !f.largoMan) f.largo = tipoProd(f.maq, nomDe(f.codigo)).largo || LARGOS[f.codigo] || 0; f.conf = false; return paint(); }
    if (a === 'modo' && f) { f.modo = v; f.conf = false; return paint(); }
    if (a === 'tmod' && f) { f.tmod = v; return paint(); }
    if (a === 'lg' && f) { f.largo = Number(v); f.largoMan = true; f.lgAuto = false; f.conf = false; S._rstd = true; return paint(); }
    if (a === 'conf' && f) { f.conf = !f.conf; return updR(); }
    if (a === 'off' && f) { const x = f.hebras[+b.dataset.i]; x.off = !x.off; return paint(); }
    if (a === 'save') return guardarRend();
    if (a === 'jdel') { if (!confirm('¿Eliminar este reporte? El operador podrá volver a registrarlo.')) return; await store.del('rendimiento', b.dataset.id); if (S.jr) S.jr.docs = null; toast('Reporte eliminado'); return cargarRend(); }
    if (a === 'jh') { S.jr.h = v; S.jr.open = null; return paint(); }
    if (a === 'jopen') { const m = b.dataset.m; S.jr.open = S.jr.open === m ? null : m; paint(); if (S.jr.open && !S.jr.hist[m]) { S.jr.hist[m] = await store.query('rendimiento', [['maq', '==', m]]).catch(() => []); paint(); } return; }
    if (a === 'stdset') {
      const t = $('#stdtxt').value, r = parseEstandar(t), say = x => { const el = $('#stdmsg'); if (el) el.innerHTML = x; };
      if (!r.filas || !Object.keys(r.std).length) return say(pill('bad', 'No se entendió', 'alert') + ' Copia las columnas A a E con el encabezado (ItemCode, Maq, StdValue, SWeight1, ItemName).');
      const d = diffEstandar(STD && STD.std, r.std), nP = new Set(Object.values(r.std).flatMap(m => Object.keys(m))).size, li = a => a.slice(0, 8).map(esc).join('<br>') + (a.length > 8 ? `<br>… y ${a.length - 8} más` : '');
      S._stdTxt = t;
      return say(`<div class="card" style="margin:6px 0"><b>Vista previa (aún no se aplica)</b><div class="sm" style="margin-top:6px">${nP} productos · ${d.nuevos} nuevos · ${d.kh.length} con kg/h distinto · ${d.pw.length} con peso distinto · ${d.quitados} que ya no estarían.</div>
      ${d.grandes.length ? `<div class="banner bad" style="margin-top:6px"><div><b>Revisar: peso cambia más de 25 %</b><div class="sm">${li(d.grandes)}</div></div></div>` : ''}
      ${r.problemas.length ? `<details style="margin-top:6px"><summary class="sm"><b>${r.problemas.length} aviso${r.problemas.length > 1 ? 's' : ''}</b> (filas ignoradas o dudosas)</summary><div class="sm" style="max-height:160px;overflow:auto">${li(r.problemas.slice(0, 200))}</div></details>` : ''}
      ${d.kh.length ? `<details style="margin-top:6px"><summary class="sm">kg/h que cambian</summary><div class="sm">${li(d.kh)}</div></details>` : ''}
      <button class="btn full" data-r="stdok" style="margin-top:8px">Aplicar este estándar</button></div>`);
    }
    if (a === 'stdok') {
      const t = S._stdTxt; if (!t) return; await store.set('config', 'estandar', { txt: t, v: ymd(new Date()), at: iso(), by: S.jefe ? S.jefe.name : '' }); await loadStd(true); S._stdTxt = null; toast('Estándar actualizado'); return paint();
    }
    if (a === 'semset') {
      const n = {}; for (const k of ['verde', 'amarillo', 'sobre', 'sobreRojo', 'guard']) { const x = toNum($('#sm_' + k).value); if (isNaN(x) || x <= 0) return toast('Revisa los valores del semáforo'); n[k] = x; }
      if (n.amarillo >= n.verde || n.sobre >= n.sobreRojo) return toast('El amarillo debe ser menor que el verde, y el sobrepeso verde menor que el rojo');
      await store.set('config', 'rend', n); RCFG = { ...SEMAFORO0, ...n }; toast('Semáforo guardado'); return paint();
    }
  } catch (err) { console.error(err); toast('Error: ' + err.message); }
});
document.addEventListener('input', e => {
  const t = e.target, f = S.rf; if (!t.dataset || t.dataset.ri === undefined || !f) return; const k = t.dataset.ri, i = +t.dataset.i;
  if (k === 'cod') { f.codigo = t.value.trim(); f.sug = false; const prev = f.tipo; rFix(f); $('#rcodmsg').innerHTML = rCodMsg(f); S._rstd = true; { const el = $('#rlargo'), need = f.tipo === 'rollo' || (conMuestra(f.maq) && f.modo === 's'); if (prev !== f.tipo || !!el !== need) { const id = document.activeElement && document.activeElement.id; paint(); if (id) { const n = $('#' + id); if (n) { n.focus(); try { n.setSelectionRange(n.value.length, n.value.length); } catch (e) { } } } return; } if (el) { el.value = f.largo || ''; const g = $('#rlgmsg'); if (g) g.textContent = f.lgAuto ? 'Tomado del nombre del producto.' : f.largo ? 'Recordado de un reporte anterior; corrígelo si cambió.' : 'El nombre del producto no trae el largo; digítalo.'; } } updR(); const sd = $('#rstd'); if (sd) sd.innerHTML = rStdHtml(f); }
  else if (k === 't') { f.hebras[i].t = t.value; f.conf = false; updR(); } else if (k === 'p') { f.hebras[i].p = t.value; f.conf = false; updR(); } else if (k === 'lm') { f.hebras[i].lm = t.value; f.conf = false; updR(); }
  else if (k === 'largo') { f.largo = t.value; f.largoMan = true; f.lgAuto = false; f.conf = false; S._rstd = true; updR(); } else if (k === 'obs') f.obs = t.value;
});
document.addEventListener('change', e => { const t = e.target; if (t.id === 'rjf' && S.jr) { S.jr.fecha = t.value; S.jr.docs = null; S.jr.open = null; paint(); cargarRend(); } });

/* ---------- control de pantalla ---------- */
function html() {
  const v = S.view; let b;
  if (S.busy && v !== 'reg') b = vBoot();
  else if (v === 'boot') b = vBoot(); else if (v === 'nocfg') b = vNoCfg(); else if (v === 'setup') b = vSetup();
  else if (['hoy', 'reg', 'rhoy', 'rreg'].includes(v) && !S.ses) b = vIdent();
  else if (v === 'hoy') b = vHoy(); else if (v === 'reg') b = vReg(); else if (v === 'rhoy') b = vRhoy(); else if (v === 'rreg') b = vRreg(); else if (v === 'cons') b = vCons(); else if (v === 'cp') b = vCp(bar); else if (v === 'jefe') b = vJefe(); else b = vBoot();
  return banners() + b;
}
function paint() {
  const a = $('#app'), sx = scrollY, keep = {}; ['jn', 'jp', 'sp1', 'sp2', 'sc', 'cq', 'idc', 'nm_Compuesto', 'nm_Reciclado', 'nlab'].forEach(i => { const e = $('#' + i); if (e) keep[i] = e.value; });
  const tbOld = $('.tabs'), tbX = tbOld ? tbOld.scrollLeft : 0;
  if (S._keep) a.classList.remove('enter'); a.innerHTML = html(); Object.keys(keep).forEach(i => { const e = $('#' + i); if (e && !e.value) e.value = keep[i]; });
  const nav = $('#nav'), show = ['hoy', 'reg', 'rhoy', 'rreg', 'cp', 'cons', 'jefe'].includes(S.view) && !(['hoy', 'reg', 'rhoy', 'rreg'].includes(S.view) && !S.ses); nav.hidden = !show; $('#navin').innerHTML = navHtml();
  { const tb = $('.tabs'); if (tb) { tb.scrollLeft = tbX; const on = tb.querySelector('[aria-pressed="true"]'); if (on) { const tr = tb.getBoundingClientRect(), orr = on.getBoundingClientRect(), l = orr.left - tr.left + tb.scrollLeft; if (orr.left < tr.left + 8 || orr.right > tr.right - 8) tb.scrollLeft = Math.max(0, l - (tb.clientWidth - on.offsetWidth) / 2); } } }
  if (S._keep) { scrollTo(0, sx); S._keep = false; }
  if (window.Tutor) Tutor.refresh();
}
function go(v) { if (v === 'hoy' || v === 'rhoy') S.after = v; S.view = v; S.setupErr = ''; if (v !== 'reg') S.form = null; if (v !== 'rreg') S.rf = null; if (v === 'hoy') ensureHoy(); if (v === 'rhoy') ensureRend(); if (v === 'cp') cpOpen(); paint(); { const ap = $('#app'); ap.classList.remove('enter'); void ap.offsetWidth; ap.classList.add('enter'); clearTimeout(S._entT); S._entT = setTimeout(() => ap.classList.remove('enter'), 900); } scrollTo(0, 0); if (v === 'jefe' && S.jefe) cargarJ(); if (v === 'cons') loadOps(); }
function cpOpen() { Promise.all([loadStd(), loadFicha()]).then(() => { if (S.view === 'cp') { S._keep = true; paint(); } }); cpEnter(); }
async function ensureHoy() {
  S.unsub.forEach(u => u()); S.unsub = [];
  if (!S.ses) return; await loadOps();
  const { cur, prev } = bloque(), fechas = [...new Set([cur.fecha, prev.fecha])]; S.regs = []; S.just = [];
  const bucketR = {}, bucketJ = {};
  fechas.forEach(f => {
    S.unsub.push(store.watch('registros', [['fecha', '==', f]], rows => { bucketR[f] = rows; S.regs = Object.values(bucketR).flat(); if (S.view === 'hoy') { S._keep = true; paint(); } }));
    S.unsub.push(store.watch('justif', [['fecha', '==', f]], rows => { bucketJ[f] = rows; S.just = Object.values(bucketJ).flat(); if (S.view === 'hoy') { S._keep = true; paint(); } }));
  });
}

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, v = b.dataset.v, f = S.form;
  try {
    if (a === 'go') return go(v);
    if (a.startsWith('cp:')) return cpClick(a, b);
    if (a === 'jg') { S.jgrp = S.jgrp === v ? '' : v; if (S.jgrp) { const g = JG.find(x => x.id === S.jgrp); if (!g.tabs.some(t => t[0] === S.jtab)) { S.jtab = g.tabs[0][0]; S.jdata = null; S.modal = null; paint(); return cargarJ(); } } return paint(); }
    if (a === 'prac') return abrirReg(pracMaq(), true);
    if (a === 'panel') return void (location.href = KPI_URL);
    if (a === 'theme') { const nt = isDark() ? 'light' : 'dark'; document.documentElement.dataset.theme = nt; try { localStorage.setItem('planta_theme', nt); } catch (e) { } return paint(); }
    if (a === 'setupGo') {
      const p1 = $('#sp1').value.trim(), p2 = $('#sp2').value.trim(), c = $('#sc').value.trim();
      if (!/^\d{4,8}$/.test(p1)) { S.setupErr = 'El PIN debe tener entre 4 y 8 dígitos.'; return paint(); }
      if (p1 !== p2) { S.setupErr = 'Los dos PIN no coinciden.'; return paint(); }
      if (c.length < 3) { S.setupErr = 'El código de planta debe tener al menos 3 caracteres.'; return paint(); }
      CFG = { pinHash: await sha(p1), plantaHash: await sha(c.toLowerCase()), compuestos: COMPUESTOS_DEF, inst: ['E170'], creado: iso() };
      await store.set('config', 'main', CFG); localStorage.setItem('fichas_planta', CFG.plantaHash); S.setupErr = ''; return go('hoy');
    }
    if (a === 'chg') { S.ses = null; localStorage.removeItem('fichas_ses'); S.ident = { name: '', t: '', h: '', code: '', ack: false }; return go(S.after || 'hoy'); }
    if (a === 'idt') { S.ident.t = v; return paint(); }
    if (a === 'idh') { S.ident.h = v; S.ident.ack = false; return paint(); }
    if (a === 'idack') { S.ident.ack = true; return paint(); }
    if (a === 'idgo') {
      const I = S.ident; if (!identOk()) return;
      if (!plantaOk()) { if ((await sha(I.code.trim().toLowerCase())) !== CFG.plantaHash) { S.setupErr = 'El código de planta no es correcto.'; return paint(); } localStorage.setItem('fichas_planta', CFG.plantaHash); }
      S.setupErr = ''; S.ses = { n: I.name.trim().replace(/\s+/g, ' '), t: I.t, h: I.h, at: Date.now() }; saveSes(S.ses);
      const id = slug(S.ses.n); store.get('operadores', id).then(o => { if (!o) { store.set('operadores', id, { name: S.ses.n, creado: iso(), recent: [] }); OPS_AT = 0; } }).catch(() => { });
      return go(S.after || 'hoy');
    }
    if (a === 'rback') { S.rf = null; return go('rhoy'); }
    if (a === 'reg') { const m = b.dataset.m; return abrirReg(m); }
    if (a === 'est') { f.estado = v; return paint(); }
    if (a === 'mot') { f.motivo = v; return paint(); }
    if (a === 'mpt') { const x = f.tolvas[+b.dataset.i]; x.tipo = v; x.det = ''; x.off = false; return paint(); }
    if (a === 'tvoff') { const x = f.tolvas[+b.dataset.i]; x.off = !x.off; if (x.off) { x.tipo = ''; x.det = ''; x.pct = ''; } return paint(); }
    if (a === 'vneg') { const k = b.dataset.k, x = f.vals[k] || (f.vals[k] = {}), i = $(`input[data-k="${k}"]`, $('#fld_' + k)), cur = String(i ? i.value : x.v || '').trim(); const nv = cur.startsWith('-') || cur.startsWith('−') ? cur.slice(1) : '-' + cur; x.v = nv; if (i) { i.value = nv; i.focus(); if (nv !== '-') i.dispatchEvent(new Event('change', { bubbles: true })); } return updCounts(); }
    if (a === 'vfix') { const k = b.dataset.k, x = f.vals[k] || (f.vals[k] = {}), i = $(`input[data-k="${k}"]`, $('#fld_' + k)); x.v = b.dataset.v; if (i) { i.value = b.dataset.v; i.dispatchEvent(new Event('change', { bubbles: true })); } const w = $('#w_' + k); if (w) w.hidden = true; return updCounts(); }
    if (a === 'opt') { const x = f.vals[b.dataset.k] || (f.vals[b.dataset.k] = {}); x.v = x.v === v ? '' : v; return paint(); }
    if (a === 'nm') { const x = f.vals[b.dataset.k] || (f.vals[b.dataset.k] = {}), m = v === 'ACTIVADO' ? 'A' : 'D'; x.m = x.m === m ? '' : m; if (x.m === 'D') x.v = ''; return paint(); }
    if (a === 'dm') { const x = f.vals[b.dataset.k] || (f.vals[b.dataset.k] = {}); const cur = x.m === 'ON' || (x.m === undefined && (x.ad || x.v || x.un)) ? 'ON' : x.m === 'OFF' ? 'OFF' : ''; if (cur === v) { x.m = ''; } else { x.m = v; if (v === 'OFF') { x.ad = ''; x.v = ''; x.un = ''; } } return paint(); }
    if (a === 'un') { const x = f.vals[b.dataset.k] || (f.vals[b.dataset.k] = {}); x.un = x.un === v ? '' : v; return paint(); }
    if (a === 'sec') { const was = f.open[v]; f.open = {}; if (!was) f.open[v] = true; paint(); if (!was) scrollAcc(v); return; }
    if (a === 'next') { const n = +v + 1, tot = grupos(f.cat).length; f.open = {}; if (n < tot) f.open[n] = true; paint(); if (n < tot) scrollAcc(n); else { const r = $('#resumen'); if (r) r.scrollIntoView({ behavior: 'smooth', block: 'center' }); } return; }
    if (a === 'goto') { const e = $('#' + v); if (e) { e.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (e.focus) setTimeout(() => e.focus(), 350); } return; }
    if (a === 'na') { const k = b.dataset.k; const x = f.vals[k] || (f.vals[k] = {}); x.na = !x.na; return paint(); }
    if (a === 'prop') { f.prop = f.prop === b.dataset.k ? null : b.dataset.k; f.propT = ''; f.pnom = ''; f.ptxt = ''; return paint(); }
    if (a === 'propT') { f.propT = v; return paint(); }
    if (a === 'propEnv') {
      if (f.prac) { f.prop = null; f.propT = ''; f.pnom = ''; f.ptxt = ''; toast('Práctica: la propuesta no se envía'); return paint(); }
      const k = b.dataset.k, p = f.cat.puntos.find(q => q.k === k), t = f.propT, nuevo = (f.pnom || '').trim(), texto = (f.ptxt || '').trim();
      if ((t === 'nombre' || t === 'agregar') && !nuevo) return toast('Escribe el nombre');
      if (t === 'otro' && !texto) return toast('Escribe tu observación');
      await guardar(store.set('propuestas', `${f.maq}_${k}_${Date.now()}`, { v: 2, maq: f.maq, k, label: p.label, tipo: t, nuevo, texto, by: S.ses.n, at: iso(), estado: 'pend' }));
      f.prop = null; f.propT = ''; f.pnom = ''; f.ptxt = ''; toast('Propuesta enviada al jefe'); return paint();
    }
    if (a === 'hist') {
      f.histOpen = !f.histOpen; paint(); if (!f.histOpen) return;
      const rs = (await store.query('registros', [['maq', '==', f.maq], ['codigo', '==', f.codigo]])).filter(r => r.id !== f.id && r.estado !== 'stop').sort((x, y) => y.fecha.localeCompare(x.fecha))[0];
      const el = $('#histp'); if (!el) return;
      el.innerHTML = rs ? `<div class="note" style="margin-top:8px"><b>Última corrida de ${esc(f.codigo)} en ${f.maq}</b><div class="muted sm">${dmy(rs.fecha)} · Turno ${rs.turno} · ${esc(opName(rs.operador))}${rs.mpDetalle ? ' · ' + esc(matShow(rs.mpDetalle)) : ''}</div><div class="scroll" style="max-height:240px;margin-top:6px"><table class="tbl">${(rs.puntos || []).filter(p => p.na || String(p.v).trim() !== '').slice(0, 60).map(p => `<tr><td>${esc(p.label)}</td><td class="n">${p.na ? 'N/A' : esc(p.v)}</td></tr>`).join('')}</table></div><button class="btn sec sm" style="margin-top:8px" data-a="hcopy" data-id="${esc(rs.id)}">Usar estos valores como punto de partida</button></div>` : '<div class="note" style="margin-top:8px">No hay registros anteriores de este producto en esta máquina.</div>';
      return;
    }
    if (a === 'hcopy') {
      const rs = await store.get('registros', b.dataset.id); if (!rs) return; let n = 0;
      (rs.puntos || []).forEach(p => { const q = f.cat.puntos.find(z => z.k === p.k && z.estado === 'vigente'); if (q && !pready(f, q)) { Object.assign(f.vals, restore({ puntos: [p] }, f.cat)); n++; } });
      f.histOpen = false; toast(`Se copiaron ${n} valores: revísalos y corrige los que cambien`); return paint();
    }
    if (a === 'save') return guardarReg();
    if (a === 'confirm') { f.anom[b.dataset.k] = 'ok'; const w = $('#w_' + b.dataset.k); if (w) w.hidden = true; return; }
    if (a === 'fix') { const k = b.dataset.k; f.vals[k] = { ...(f.vals[k] || {}), v: '' }; const i = $(`[data-k="${k}"]`); if (i) { i.value = ''; i.focus(); } const w = $('#w_' + k); if (w) w.hidden = true; return updCounts(); }
    if (a === 'ct') { S.cons.t = v; return paint(); }
    if (a === 'cpick') { S.cons.q = PROD[v] ? v : S.cons.q; return consultar(v); }
    if (a === 'cbuscar') {
      const q = ($('#cq').value || '').trim(); S.cons.q = q; S.cons.m = $('#cm').value; if (!q) return toast('Escribe un código o un nombre');
      const r = buscarProd(q); if (!r.length) { S.cons.res = []; S.cons.regs = null; toast('No encontré ese producto en la base'); return paint(); }
      if (r.length === 1 || PROD[q]) return consultar(r[0][0]); S.cons.res = r; S.cons.regs = null; return paint();
    }
    // jefe
    if (a === 'jgo') {
      const n = ($('#jn').value || '').trim().replace(/\s+/g, ' '), p = ($('#jp').value || '').trim(); if (!n) { S.setupErr = 'Escribe tu nombre.'; return paint(); }
      if ((await sha(p)) !== CFG.pinHash) { S.setupErr = 'PIN incorrecto.'; return paint(); }
      S.jefe = { name: n }; S.setupErr = ''; S.jf.fecha = S.jf.fecha || slotAt(now()).fecha; S.jf.hasta = S.jf.hasta || ymd(now()); S.jf.desde = S.jf.desde || addDays(ymd(now()), -7); paint(); return cargarJ();
    }
    if (a === 'jout') { S.jefe = null; return paint(); }
    if (a === 'jt') { S.jtab = v; S.jdata = null; S.modal = null; paint(); return cargarJ(); }
    if (a === 'jjust') { S.modal = { t: 'just', m: b.dataset.m, h: b.dataset.h }; return paint(); }
    if (a === 'jcerrar') { S.modal = null; return paint(); }
    if (a === 'jmot' || a === 'jmotOtro') {
      const mo = S.modal, motivo = a === 'jmot' ? v : (($('#jotro') || {}).value || '').trim(); if (!motivo) return toast('Escribe el motivo');
      await guardar(store.set('justif', `${S.jf.fecha}_${mo.m}_${mo.h}`, { fecha: S.jf.fecha, maq: mo.m, h: mo.h, motivo, by: S.jefe.name, at: iso() })); S.modal = null; toast('Justificación guardada'); return cargarJ();
    }
    if (a === 'jquitarJ') { const mo = S.modal; await guardar(store.del('justif', `${S.jf.fecha}_${mo.m}_${mo.h}`)); S.modal = null; return cargarJ(); }
    if (a === 'cest') { const cat = S.jdata.cat, p = cat.puntos.find(q => q.k === b.dataset.k); p.estado = v; await saveCat(cat, S.jf.maq); toast('Catálogo actualizado'); return paint(); }
    if (a === 'cren') { S.modal = { t: 'ren', k: b.dataset.k }; return paint(); }
    if (a === 'crenOk') { const cat = S.jdata.cat, p = cat.puntos.find(q => q.k === b.dataset.k), n = ($('#rnom').value || '').trim(); if (!n) return; p.label = n; p.xl = ''; S.modal = null; await saveCat(cat, S.jf.maq); toast('Nombre actualizado; los registros antiguos conservan el suyo'); return paint(); }
    if (a === 'cadd') {
      const n = ($('#nlab').value || '').trim(); if (!n) return toast('Escribe el nombre del punto'); const cat = S.jdata.cat, sec = $('#nsec').value;
      const idx = cat.puntos.map(p => p.sec).lastIndexOf(sec); cat.puntos.splice(idx + 1, 0, { k: 'n' + Date.now().toString(36), sec, label: n, xl: '', estado: 'vigente' }); await saveCat(cat, S.jf.maq); toast('Punto agregado'); return paint();
    }
    if (a === 'pap' || a === 'pre') {
      const p = findProp(b.dataset.id); if (!p) return;
      if (a === 'pap') {
        const inp = document.getElementById('pn_' + p.id), nombre = inp ? inp.value.trim() : '';
        if ((p.tipo === 'nombre' || p.tipo === 'agregar') && !nombre) return toast('Escribe el nombre final');
        if (p.tipo === 'quitar' && !confirm(`¿Eliminar «${p.label}» de ${p.maq}? Los registros antiguos lo conservan.`)) return;
        await aplicarProp(p, nombre);
      }
      await store.update('propuestas', p.id, { estado: a === 'pap' ? 'ok' : 'no', resuelta: iso(), por: S.jefe.name }); toast(a === 'pap' ? 'Aprobado' : 'Rechazado'); return cargarJ();
    }
    if (a === 'pexp') {
      const el = $('#pxmsg'), rows = [['Máquina', 'Punto', 'Tipo', 'Detalle', 'Autor', 'Fecha']];
      S.jdata.all.slice().sort((x, y) => x.maq.localeCompare(y.maq) || String(x.at).localeCompare(String(y.at))).forEach(p => rows.push([p.maq, p.label, PTIPO_TXT[p.tipo] || p.tipo, [p.nuevo, p.texto].filter(Boolean).join(' · '), opName(p.by), p.at ? dmy(String(p.at).slice(0, 10)) : '']));
      const bytes = await xlsxSimple('Propuestas', rows, [10, 40, 18, 50, 20, 12]); descargar(bytes, `PROPUESTAS_PENDIENTES_${ymd(new Date())}.xlsx`); if (el) el.innerHTML = pill('ok', 'Listo', 'check') + ' Se descargó el Excel'; return;
    }
    if (a === 'cmov') {
      const cat = S.jdata.cat, P = cat.puntos, i = P.findIndex(q => q.k === b.dataset.k), d = +v, j = i + d;
      if (i < 0 || j < 0 || j >= P.length || P[j].sec !== P[i].sec) return toast(d < 0 ? 'Ya es el primero de su sección' : 'Ya es el último de su sección');
      [P[i], P[j]] = [P[j], P[i]]; await saveCat(cat, S.jf.maq); S._keep = true; return paint();
    }
    if (a === 'cheb') {
      const cat = S.jdata.cat, i = cat.puntos.findIndex(q => q.k === b.dataset.k), p = cat.puntos[i]; if (!p) return;
      const n = prompt('Nombres de las hebras, separados por coma (ej. A, B  o  1, 2, 3, 4).\nEl punto «' + p.label + '» se repetirá una vez por hebra.', '1, 2'); if (!n) return;
      const H = n.split(',').map(x => x.trim()).filter(Boolean); if (H.length < 2) return toast('Escribe al menos dos hebras');
      const nuevos = H.map((h, j) => ({ ...p, k: j === 0 ? p.k : 'n' + Date.now().toString(36) + j, label: `${p.label} · Hebra ${h}`, xl: '' }));
      cat.puntos.splice(i, 1, ...nuevos); await saveCat(cat, S.jf.maq); toast('Punto repetido por hebra'); return paint();
    }
    if (a === 'cdelp') {
      const cat = S.jdata.cat, p = cat.puntos.find(q => q.k === b.dataset.k); if (!p || !confirm(`¿Eliminar «${p.label}» de ${S.jf.maq}?\n\nLos registros antiguos lo conservan. Esto no se puede deshacer.`)) return;
      cat.puntos = cat.puntos.filter(q => q.k !== p.k); await saveCat(cat, S.jf.maq); toast('Punto eliminado'); return paint();
    }
    if (a === 'cdels') {
      const cat = S.jdata.cat, secs = [...new Set(cat.puntos.map(p => p.sec))], sec = secs[+b.dataset.s], n = cat.puntos.filter(p => p.sec === sec).length;
      if (!confirm(`¿Eliminar la sección «${sec}» completa de ${S.jf.maq} (${n} puntos)?\n\nLos registros antiguos la conservan. Esto no se puede deshacer.`)) return;
      cat.puntos = cat.puntos.filter(p => p.sec !== sec); await saveCat(cat, S.jf.maq); toast('Sección eliminada'); return paint();
    }
    if (a === 'opdel') {
      const n = b.dataset.n; if (!confirm(`¿Eliminar a «${n}» de la lista de operadores?\n\nSus registros antiguos conservan el nombre. Si vuelve a registrarse, se crea de nuevo.`)) return;
      await store.del('operadores', slug(n)); await loadOps(true); toast('Operador eliminado'); return paint();
    }
    if (a === 'madd') { const t = b.dataset.t, n = (($('#nm_' + t) || {}).value || '').trim().replace(/\s+/g, ' '); if (!n) return; const L = matList(t); if (L.some(x => clave(x) === clave(n))) return toast('Ya existe uno igual'); await cfgUpdate({ [matKey(t)]: [...L, n] }); return paint(); }
    if (a === 'mdel') { const t = b.dataset.t, L = matList(t), x = L[+b.dataset.i]; if (!confirm(`¿Eliminar «${x}» de la lista de ${t.toLowerCase()}s?`)) return; await cfgUpdate({ [matKey(t)]: L.filter((_, i) => i !== +b.dataset.i) }); return paint(); }
    if (a === 'mren') {
      const t = b.dataset.t, L = matList(t), old = L[+b.dataset.i], n = (prompt('Nuevo nombre para «' + old + '»', old) || '').trim().replace(/\s+/g, ' '); if (!n || n === old) return;
      const al = { ...(CFG.matAlias || {}) }; Object.keys(al).forEach(k => { if (al[k] === old) al[k] = n; }); al[old] = n;
      await cfgUpdate({ [matKey(t)]: L.map((x, i) => i === +b.dataset.i ? n : x), matAlias: al }); toast('Renombrado; los registros antiguos se verán con el nombre nuevo'); return paint();
    }
    if (a === 'mdup') { S.dup = true; return paint(); }
    if (a === 'mdupx') { S.dup = false; return paint(); }
    if (a === 'mfus') {
      const p = dupPairs()[+b.dataset.n]; if (!p) return; const keep = b.dataset.keep === 'a' ? p.a : p.b, drop = keep === p.a ? p.b : p.a;
      if (!confirm(`Fusionar: se deja «${keep}» y desaparece «${drop}».`)) return;
      const al = { ...(CFG.matAlias || {}) }; Object.keys(al).forEach(k => { if (al[k] === drop) al[k] = keep; }); al[drop] = keep;
      await cfgUpdate({ [matKey(p.t)]: matList(p.t).filter(x => x !== drop), matAlias: al }); toast('Fusionados'); return paint();
    }
    if (a === 'ajver') { S.aj = { busy: true, plan: [] }; paint(); S.aj = { plan: await planAjustes() }; return paint(); }
    if (a === 'ajx') { S.aj = null; return paint(); }
    if (a === 'repver') { S.rep = { busy: true }; paint(); S.rep = { n: await tolvasVacias(false) }; return paint(); }
    if (a === 'repok') { S.rep = { busy: true }; paint(); S.rep = { n: await tolvasVacias(true), done: true }; return paint(); }
    if (a === 'repx') { S.rep = null; return paint(); }
    if (a === 'ajok') {
      if (!confirm('¿Aplicar los ajustes acordados al catálogo?')) return;
      S.aj.busy = true; paint(); const r = await aplicarAjustes(); const plan = await planAjustes(); S.aj = { plan, msg: `Listo: ${r.hechos} ajuste${r.hechos === 1 ? '' : 's'} aplicado${r.hechos === 1 ? '' : 's'}; ${r.res} propuesta${r.res === 1 ? '' : 's'} marcada${r.res === 1 ? '' : 's'} como resuelta${r.res === 1 ? '' : 's'}.` }; return paint();
    }
    if (a === 'fusion') { const x = $('#fa').value, y = $('#fb').value; if (!x || !y || x === y) return toast('Elige dos nombres distintos'); await store.update('operadores', slug(x), { alias: y }); await loadOps(true); toast('Fusionados'); return paint(); }
    if (a === 'cdadd') { const n = ($('#ncomp').value || '').trim(); if (!n) return; CFG.compuestos = [...(CFG.compuestos || []), n]; await store.update('config', 'main', { compuestos: CFG.compuestos }); return paint(); }
    if (a === 'cdel') { CFG.compuestos = CFG.compuestos.filter((_, i) => i !== +b.dataset.i); await store.update('config', 'main', { compuestos: CFG.compuestos }); return paint(); }
    if (a === 'cinst') { const s = new Set(CFG.inst || []); s.has(v) ? s.delete(v) : s.add(v); CFG.inst = [...s]; await store.update('config', 'main', { inst: CFG.inst }); return paint(); }
    if (a === 'ccred') {
      const p = ($('#npin').value || '').trim(), c = ($('#ncod').value || '').trim(), up = {};
      if (p) { if (!/^\d{4,8}$/.test(p)) return toast('El PIN debe tener 4 a 8 dígitos'); up.pinHash = await sha(p); } if (c) { if (c.length < 3) return toast('Código demasiado corto'); up.plantaHash = await sha(c.toLowerCase()); }
      if (!Object.keys(up).length) return toast('No hay cambios'); Object.assign(CFG, up); await store.update('config', 'main', up); if (up.plantaHash) localStorage.setItem('fichas_planta', CFG.plantaHash); return toast('Guardado');
    }
    if (a === 'cprueba') { const el = $('#pr'); el.textContent = 'Probando…'; try { el.innerHTML = pill('ok', 'OK', 'check') + ' ' + esc(await store.prueba()); } catch (err) { el.innerHTML = `<div class="err">${esc(err.message)}<br>${esc(err.code || '')}</div>`; } return; }
    if (a === 'expdia') return exportar('dia');
    if (a === 'expmaq') return exportar('maq');
    if (a === 'expresp') return respaldo(v || 'fichas');
  } catch (err) { console.error(err); toast('Algo falló: ' + err.message); }
});
document.addEventListener('input', e => {
  const t = e.target, f = S.form;
  if (t.id === 'idn') { S.ident.name = t.value; const g = $('#idgo'); if (g) { g.disabled = !identOk(); g.style.opacity = identOk() ? 1 : .5; } }
  else if (t.id === 'idc') S.ident.code = t.value;
  else if (f && t.id === 'cod') { f.codigo = t.value.trim(); $('#codmsg').innerHTML = codMsg(f.codigo); $('#cambio').innerHTML = cambioMsg(f); const hb = $('[data-a="hist"]'); if (hb) { hb.disabled = !PROD[f.codigo]; hb.style.opacity = PROD[f.codigo] ? 1 : .5; } }
  else if (f && t.dataset && t.dataset.tv !== undefined) { f.tolvas[+t.dataset.tv].det = t.value; updCounts(); }
  else if (f && t.dataset && t.dataset.tp !== undefined) { f.tolvas[+t.dataset.tp].pct = t.value; updCounts(); }
  else if (f && t.dataset && t.dataset.ad) { (f.vals[t.dataset.ad] || (f.vals[t.dataset.ad] = {})).ad = t.value; updCounts(); }
  else if (f && t.dataset && t.dataset.dv) { (f.vals[t.dataset.dv] || (f.vals[t.dataset.dv] = {})).v = t.value; updCounts(); }
  else if (f && t.id === 'obs') f.obs = t.value;
  else if (f && t.id === 'pnom') f.pnom = t.value;
  else if (f && t.id === 'ptxt') f.ptxt = t.value;
  else if (f && t.dataset && t.dataset.k) { const x = f.vals[t.dataset.k] || (f.vals[t.dataset.k] = {}); x.v = t.value; updCounts(); }
});
document.addEventListener('change', e => {
  const t = e.target, f = S.form;
  if (f && t.dataset && (t.dataset.tv !== undefined || t.dataset.tp !== undefined || t.dataset.ad || t.dataset.dv)) return;
  if (f && t.dataset && t.dataset.k && t.tagName === 'INPUT') {
    const k = t.dataset.k; const nv = normNum(t.value); if (nv !== t.value) { t.value = nv; (f.vals[k] || (f.vals[k] = {})).v = nv; updCounts(); }
    const pp = f.cat.puntos.find(q => q.k === k), w = $('#w_' + k); { const fw = $('#fw'); if (fw) { const m = formAviso(f); fw.hidden = !m; fw.textContent = m; } }
    if (pp && pp.vac) { const c = vacChk(t.value); if (!c.ok && String(t.value).trim() !== '') { vacAviso(k, c, t.value); return; } }
    const r = pp && pp.noanom ? null : esAnormal(t.value, pp && pp.vac ? (f.hist[k] || []).map(h => -Math.abs(h)) : f.hist[k]);
    if (w && r && f.anom[k] !== 'ok') { w.hidden = false; w.innerHTML = `Valor anormal para esta máquina. ¿Confirmas? (lo habitual está cerca de ${Math.round(r.m * 100) / 100})<div class="row"><button class="btn sm" data-a="confirm" data-k="${k}">Confirmar</button><button class="btn ghost sm" data-a="fix" data-k="${k}">Corregir</button></div>`; } else if (w) w.hidden = true;
    return;
  }
  if (t.dataset && t.dataset.ctipo && S.jdata && S.jdata.cat) {
    (async () => { const cat = S.jdata.cat, p = cat.puntos.find(q => q.k === t.dataset.ctipo); if (!p) return; p.t = t.value;
      if (p.t === 'sel') { const o = prompt('Escribe las opciones separadas por coma (ej. 4, 6)', (p.opts || []).join(', ')); p.opts = (o || '').split(',').map(x => x.trim()).filter(Boolean); if (!p.opts.length) { p.t = 'num'; } }
      if (p.t === 'act') { if (confirm('¿Al marcar DESACTIVADO se anula el resto de los puntos de esta sección?\n\nAceptar = sí (ej. co-extrusora completa)\nCancelar = no, solo este punto')) p.dep = 'sec'; else delete p.dep; }
      if (p.t === 'num') delete p.t; await saveCat(cat, S.jf.maq); toast('Tipo de campo guardado'); paint(); })(); return;
  }
  if (t.id === 'cm') { S.cons.m = t.value; S.cons.regs = null; return paint(); }
  if (t.id === 'jfecha') { S.jf.fecha = t.value; S.jdata = null; paint(); return cargarJ(); }
  if (t.id === 'jm') { S.jf.maq = t.value; S.jdata = null; S.modal = null; paint(); return cargarJ(); }
  if (t.id === 'edia') S.jf.fecha = t.value; if (t.id === 'em') S.jf.maq = t.value; if (t.id === 'ed') S.jf.desde = t.value; if (t.id === 'eh') S.jf.hasta = t.value;
});
addEventListener('online', paint); addEventListener('offline', paint);

/* ---------- arranque ---------- */
/* ----- Jefe: grupos por herramienta (cada una con su «Gestión») ----- */
const JG = [
  { id: 'fichas', t: 'Fichas de Parámetros', ic: 'clip', tabs: [['cump', 'Cumplimiento'], ['pend', 'Pendientes'], ['cat', 'Catálogo'], ['mat', 'Materiales e instalación'], ['aju', 'Ajustes acordados'], ['exf', 'Exportar y respaldo']] },
  { id: 'rend', t: 'Reporte de rendimiento', ic: 'gauge', tabs: [['rend', 'Reportes y correcciones'], ['exr', 'Respaldo']] },
  { id: 'prod', t: 'Control de producción', ic: 'box', tabs: [['pcorr', 'Correcciones'], ['pcfg', 'Configuración'], ['pmot', 'Motivos'], ['pkeys', 'Claves'], ['pres', 'Respaldo']] },
  { id: 'gen', t: 'Ajustes generales', ic: 'lock', tabs: [['ope', 'Operadores'], ['mot', 'Motivos'], ['prodcat', 'Estándares y productos'], ['pin', 'PIN y código de planta'], ['conx', 'Conexión']] },
];
function irGestion(g) { const grp = JG.find(x => x.id === g) || JG[0]; S.jgrp = grp.id; S.jtab = grp.tabs[0][0]; S.jdata = null; S.modal = null; go('jefe'); if (S.jefe) cargarJ(); }
initCtrl({ largoDe, tipoDe, largoAuto, saveLargo, S, store: () => store, esc, ic, bar, pill, TQ, toast, paint, now, iso, guardar, RCFG: () => RCFG, uhOf, pesoOf, nomDe, fichaOf, fichaTodo, stdTiene, motivos, saveMotivos, saveFichaOver, irGestion, respaldoTool: respaldo });
document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.cp !== undefined && S.view !== 'x') { if (/^(gpq)$/.test(t.dataset.cp)) return gestInput(t); cpInput(t); } });
document.addEventListener('change', e => { const t = e.target; if (t && t.dataset && t.dataset.cp !== undefined) cpChange(t); });
document.addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (!a || !/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) flushPend(); }, 300));
(async function () {
  paint();
  try {
    [store, CAT0, PROD] = await Promise.all([abrirAlmacen(), getJSON('catalog.json'), getJSON('products.json')]);
    CFG = await store.get('config', 'main'); S.ses = loadSes();
    if (!CFG) S.view = (store.mode === 'demo' || location.hash === '#setup') ? 'setup' : 'nocfg'; else { S.view = new URLSearchParams(location.search).get('v') || 'hoy'; await loadOps(); }
    if (S.view === 'hoy') await ensureHoy(); if (S.view === 'rhoy' || S.view === 'rreg') { S.after = 'rhoy'; S.view = 'rhoy'; await ensureRend(); } if (S.view === 'cp') cpOpen();
  } catch (e) { console.error(e); $('#app').innerHTML = `<main><div class="err">No se pudo iniciar la app: ${esc(e.message)}</div></main>`; return; }
  if (window.Tutor) Tutor.init({ app: 'fichas', tours: TOURS, lessons: LESSONS, intro: 't-fichas', isJefe: () => !!S.jefe, visible: () => ['hoy', 'rhoy', 'cp', 'cons', 'jefe'].includes(S.view) && (!!S.ses || ['cp', 'cons', 'jefe'].includes(S.view)), fabBottom: () => 74, ready: () => !!S.ses && S.view === 'hoy', goto: v => { if (v === 'prac') return abrirReg(pracMaq(), true); if (v === 'jefe' && !S.jefe) return; if (S.view === 'reg' && S.form && S.form.prac) S.form = null; go(v); } });
  try { const NV = VERSION, had = localStorage.getItem('tutor_v1_fichas'); if (localStorage.getItem('fichas_nov') !== NV) { localStorage.setItem('fichas_nov', NV); if (had) { let n = 0; const iv = setInterval(() => { if (++n > 40) return clearInterval(iv); if (window.Tutor && S.ses && S.view === 'hoy' && !document.querySelector('.tu-layer:not([hidden])')) { clearInterval(iv); Tutor.lesson('n-181'); } }, 1500); } } } catch (e) { }
  paint();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
