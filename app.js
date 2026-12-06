/* Cuentas Claras — control de gastos (piloto).
   Todo se guarda en el propio dispositivo (localStorage). No hay servidor ni cuentas. */
(function () {
  "use strict";
  const CFG = window.CC_CONFIG || { version: "0.0.0" };
  const CLAVE = "cuentasClaras.v1";

  // ---------- Datos ----------
  const CAT_GASTO = ["Súper / despensa", "Comida fuera", "Transporte", "Casa / renta", "Servicios",
    "Salud", "Cuidado personal", "Ropa", "Suscripciones", "Entretenimiento", "Educación",
    "Mascotas", "Regalos", "Deudas / tarjetas", "Otros"];
  const CAT_INGRESO = ["Sueldo", "Ingreso extra", "Venta", "Regalo", "Reembolso", "Otro ingreso"];
  const MEDIOS = ["Efectivo", "Débito", "Tarjeta de crédito", "Transferencia"];

  function nuevo() {
    return {
      v: 1,
      creado: new Date().toISOString(),
      ajustes: { nombre: "", periodo: "quincena", saldoInicial: 0 },
      categorias: { gasto: CAT_GASTO.slice(), ingreso: CAT_INGRESO.slice() },
      topes: {},
      movs: [],
      ultimoRespaldo: null,
      vistoBienvenida: false
    };
  }
  function cargar() {
    try {
      const d = JSON.parse(localStorage.getItem(CLAVE));
      if (d && d.v === 1) return Object.assign(nuevo(), d);
    } catch (e) { /* datos dañados: se empieza de cero */ }
    return nuevo();
  }
  let D = cargar();
  function guardar() { localStorage.setItem(CLAVE, JSON.stringify(D)); }

  // ---------- Utilidades ----------
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
  const pesos = (n) => fmt.format(Math.round((n || 0) * 100) / 100);
  const hoyISO = () => aISO(new Date());
  function aISO(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function deISO(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
    "septiembre", "octubre", "noviembre", "diciembre"];
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const num = (v) => { const n = parseFloat(String(v).replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : 0; };

  // Periodo: quincena (1–15, 16–fin) o mes. "desplaz" = cuántos periodos atrás/adelante.
  function periodo(desplaz) {
    const h = new Date();
    if (D.ajustes.periodo === "mes") {
      const ini = new Date(h.getFullYear(), h.getMonth() + desplaz, 1);
      const fin = new Date(ini.getFullYear(), ini.getMonth() + 1, 0);
      return { ini: aISO(ini), fin: aISO(fin), nombre: MESES[ini.getMonth()] + " " + ini.getFullYear() };
    }
    let idx = h.getFullYear() * 24 + h.getMonth() * 2 + (h.getDate() > 15 ? 1 : 0) + desplaz;
    const y = Math.floor(idx / 24), resto = idx - y * 24, m = Math.floor(resto / 2), seg = resto % 2;
    const ini = new Date(y, m, seg ? 16 : 1);
    const fin = seg ? new Date(y, m + 1, 0) : new Date(y, m, 15);
    return {
      ini: aISO(ini), fin: aISO(fin),
      nombre: ini.getDate() + "–" + fin.getDate() + " de " + MESES[m] + (y !== h.getFullYear() ? " " + y : "")
    };
  }
  const enRango = (m, p) => m.fecha >= p.ini && m.fecha <= p.fin;
  function sumar(lista, tipo) { return lista.filter((m) => m.tipo === tipo).reduce((a, m) => a + m.monto, 0); }
  function saldoTotal() { return D.ajustes.saldoInicial + sumar(D.movs, "ingreso") - sumar(D.movs, "gasto"); }

  // ---------- Navegación ----------
  let tab = "inicio", desplaz = 0, filtroTexto = "";
  document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => {
    tab = b.dataset.tab;
    document.querySelectorAll(".tabs button").forEach((x) => x.classList.toggle("activo", x === b));
    pintar(); window.scrollTo(0, 0);
  }));
  $("#btnAgregar").addEventListener("click", () => editarMov(null));

  function pintar() {
    $("#titulo").textContent = D.ajustes.nombre ? "Cuentas de " + D.ajustes.nombre : "Cuentas Claras";
    const v = $("#vista");
    if (tab === "inicio") v.innerHTML = vistaInicio();
    else if (tab === "movs") v.innerHTML = vistaMovs();
    else if (tab === "topes") v.innerHTML = vistaTopes();
    else v.innerHTML = vistaAjustes();
    enlazar(v);
    pintarAvisos();
  }

  // ---------- Inicio ----------
  function vistaInicio() {
    const p = periodo(desplaz);
    const lista = D.movs.filter((m) => enRango(m, p));
    const ing = sumar(lista, "ingreso"), gas = sumar(lista, "gasto"), queda = ing - gas;
    const tot = saldoTotal();
    let h = `<div class="periodo">
      <button class="flecha" data-acc="prev" aria-label="Periodo anterior">‹</button>
      <strong>${esc(p.nombre)}${desplaz === 0 ? "" : ""}</strong>
      <button class="flecha" data-acc="next" aria-label="Periodo siguiente">›</button></div>
    <div class="resumen">
      <div class="cifra grande"><small>Te queda este periodo</small><b class="${queda < 0 ? "neg" : ""}">${pesos(queda)}</b></div>
      <div class="cifra"><small>Entró</small><b>${pesos(ing)}</b></div>
      <div class="cifra"><small>Gastaste</small><b>${pesos(gas)}</b></div>
    </div>
    <div class="card" style="margin-top:12px"><small class="ayuda">Dinero total (saldo inicial + todo lo que ha entrado − todo lo gastado)</small><br><b class="${tot < 0 ? "neg" : ""}" style="font-size:1.2rem">${pesos(tot)}</b></div>`;

    // Topes
    const conTope = D.categorias.gasto.filter((c) => D.topes[c] > 0);
    const gastoCat = {};
    lista.filter((m) => m.tipo === "gasto").forEach((m) => { gastoCat[m.cat] = (gastoCat[m.cat] || 0) + m.monto; });
    h += `<div class="card"><h2>Topes de gasto</h2>`;
    if (!conTope.length) {
      h += `<p class="ayuda">Aún no pones topes. Un tope es lo máximo que quieres gastar en algo cada ${D.ajustes.periodo === "mes" ? "mes" : "quincena"} (por ejemplo, $1,000 en comida fuera).</p>
        <button class="btn sec" data-ir="topes">Poner mis topes</button>`;
    } else {
      conTope.forEach((c) => {
        const g = gastoCat[c] || 0, t = D.topes[c], pct = Math.min(100, (g / t) * 100);
        const cls = g > t ? "rojo" : pct >= 80 ? "ambar" : "";
        h += `<div class="barra-fila"><div class="arriba"><span>${esc(c)}</span><span>${pesos(g)} de ${pesos(t)}</span></div>
          <div class="barra"><i class="${cls}" style="width:${pct}%"></i></div>
          <div class="nota-barra ${g > t ? "rojo" : ""}">${g > t ? "Te pasaste por " + pesos(g - t) : "Te quedan " + pesos(t - g)}</div></div>`;
      });
    }
    h += `</div>`;

    // Gasto por categoría sin tope
    const sinTope = Object.keys(gastoCat).filter((c) => !(D.topes[c] > 0)).sort((a, b) => gastoCat[b] - gastoCat[a]);
    if (sinTope.length) {
      h += `<div class="card"><h2>Otros gastos del periodo</h2><ul class="lista">` +
        sinTope.map((c) => `<li style="cursor:default"><span class="que"><b>${esc(c)}</b></span><span class="monto">${pesos(gastoCat[c])}</span></li>`).join("") +
        `</ul></div>`;
    }

    // Últimos
    const ult = lista.slice().sort(ordenar).slice(0, 5);
    h += `<div class="card"><h2>Últimos movimientos</h2>` +
      (ult.length ? `<ul class="lista">${ult.map(filaMov).join("")}</ul>`
        : `<div class="vacio">Sin movimientos en este periodo.<br>Toca <b>+</b> para anotar un gasto.</div>`) + `</div>`;
    return h;
  }
  const ordenar = (a, b) => (b.fecha + b.creado).localeCompare(a.fecha + a.creado);
  function filaMov(m) {
    const f = deISO(m.fecha);
    return `<li data-mov="${m.id}"><span class="que"><b>${esc(m.nota || m.cat)}</b>
      <small>${esc(m.nota ? m.cat : "")}${m.nota ? " · " : ""}${f.getDate()} ${MESES[f.getMonth()].slice(0, 3)}${m.medio ? " · " + esc(m.medio) : ""}</small></span>
      <span class="monto ${m.tipo}">${m.tipo === "ingreso" ? "+" : "−"}${pesos(m.monto)}</span></li>`;
  }

  // ---------- Movimientos ----------
  function vistaMovs() {
    const q = filtroTexto.trim().toLowerCase();
    const lista = D.movs.filter((m) => !q || (m.nota + " " + m.cat + " " + (m.medio || "")).toLowerCase().includes(q)).sort(ordenar);
    let h = `<input type="search" id="buscar" placeholder="Buscar (ej. gasolina, súper)" value="${esc(filtroTexto)}">`;
    if (!lista.length) return h + `<div class="vacio">${D.movs.length ? "Nada coincide con la búsqueda." : "Todavía no hay movimientos.<br>Toca <b>+</b> para anotar el primero."}</div>`;
    let diaAct = "";
    h += `<div class="card" style="margin-top:12px">`;
    lista.forEach((m) => {
      if (m.fecha !== diaAct) {
        if (diaAct) h += `</ul>`;
        diaAct = m.fecha;
        const f = deISO(m.fecha);
        h += `<div class="dia">${f.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" })}</div><ul class="lista">`;
      }
      h += filaMov(m);
    });
    h += `</ul></div><p class="ayuda" style="text-align:center">Toca un movimiento para cambiarlo o borrarlo.</p>`;
    return h;
  }

  // ---------- Topes ----------
  function vistaTopes() {
    const per = D.ajustes.periodo === "mes" ? "mes" : "quincena";
    let h = `<div class="card"><h2>¿Cuánto quieres gastar como máximo por ${per}?</h2>
      <p class="ayuda">Deja en blanco lo que no quieras vigilar. Te aviso con amarillo al llegar al 80% y con rojo si te pasas.</p>`;
    D.categorias.gasto.forEach((c) => {
      h += `<div class="tope-fila"><span>${esc(c)}</span>
        <input type="number" inputmode="decimal" min="0" step="1" placeholder="Sin tope" data-tope="${esc(c)}" value="${D.topes[c] > 0 ? D.topes[c] : ""}"></div>`;
    });
    h += `</div>`;
    const total = Object.values(D.topes).reduce((a, b) => a + (b > 0 ? b : 0), 0);
    h += `<div class="card"><b>Total de topes: ${pesos(total)}</b> por ${per}</div>`;
    return h;
  }

  // ---------- Ajustes ----------
  function vistaAjustes() {
    const a = D.ajustes;
    const resp = D.ultimoRespaldo ? new Date(D.ultimoRespaldo).toLocaleDateString("es-MX", { day: "numeric", month: "long" }) : "nunca";
    return `
    <div class="card"><h2>💬 ¿Qué te parece la app?</h2>
      <p class="ayuda">Es una prueba. Tus comentarios sirven para mejorarla.</p>
      <button class="btn" data-acc="comentar">Enviar comentarios</button></div>

    <div class="card"><h2>Tus datos</h2>
      <label class="campo">Tu nombre (opcional)</label>
      <input type="text" id="aNombre" value="${esc(a.nombre)}" placeholder="Ej. Ana">
      <label class="campo">¿Cada cuánto te pagan / haces tu presupuesto?</label>
      <div class="seg" id="aPeriodo">
        <button data-v="quincena" class="${a.periodo !== "mes" ? "on" : ""}">Por quincena</button>
        <button data-v="mes" class="${a.periodo === "mes" ? "on" : ""}">Por mes</button></div>
      <label class="campo">Dinero que tenías al empezar (cuentas + efectivo)</label>
      <input type="number" inputmode="decimal" id="aSaldo" value="${a.saldoInicial || ""}" placeholder="0"></div>

    <div class="card"><h2>Respaldo</h2>
      <p class="ayuda">Tus datos viven <b>solo en este teléfono</b>. Si lo pierdes, lo cambias o borras la app, se pierden. Guarda un respaldo de vez en cuando (en tus archivos, correo o WhatsApp contigo mismo).<br>Último respaldo: <b>${resp}</b>.</p>
      <button class="btn" data-acc="respaldar">Guardar respaldo</button>
      <button class="btn sec" data-acc="restaurar">Recuperar un respaldo</button>
      <input type="file" id="archivoResp" accept=".json,application/json" hidden></div>

    <div class="card"><h2>Categorías</h2>
      <p class="ayuda">Agrega o quita categorías de gasto.</p>
      ${D.categorias.gasto.map((c, i) => `<div class="cat-fila"><span>${esc(c)}</span><button data-quitarcat="${i}" aria-label="Quitar">✕</button></div>`).join("")}
      <div class="fila-botones"><input type="text" id="nuevaCat" placeholder="Nueva categoría"><button class="btn" style="width:auto;margin:0;padding:0 18px" data-acc="agregarcat">Agregar</button></div></div>

    <div class="card"><h2>Instalar en tu teléfono</h2>
      <button class="btn sec" data-acc="instalar">Ver cómo instalarla</button></div>

    <div class="card"><h2>Empezar de cero</h2>
      <p class="ayuda">Borra todos tus movimientos y ajustes de este teléfono.</p>
      <button class="btn peligro" data-acc="borrartodo">Borrar todo</button></div>

    <div class="version">Cuentas Claras · versión ${esc(CFG.version)} · piloto</div>`;
  }

  // ---------- Eventos de cada vista ----------
  function enlazar(v) {
    v.querySelectorAll("[data-mov]").forEach((li) => li.addEventListener("click", () => editarMov(D.movs.find((m) => m.id === li.dataset.mov))));
    v.querySelectorAll("[data-ir]").forEach((b) => b.addEventListener("click", () => $(`.tabs [data-tab="${b.dataset.ir}"]`).click()));
    v.querySelectorAll("[data-acc]").forEach((b) => b.addEventListener("click", () => accion(b.dataset.acc)));
    const bus = $("#buscar", v);
    if (bus) bus.addEventListener("input", () => {
      filtroTexto = bus.value; const pos = bus.selectionStart; pintar();
      const n = $("#buscar"); n.focus(); n.setSelectionRange(pos, pos);
    });
    v.querySelectorAll("[data-tope]").forEach((inp) => inp.addEventListener("change", () => {
      const n = num(inp.value);
      if (n > 0) D.topes[inp.dataset.tope] = n; else delete D.topes[inp.dataset.tope];
      guardar(); pintar();
    }));
    const nom = $("#aNombre", v);
    if (nom) nom.addEventListener("change", () => { D.ajustes.nombre = nom.value.trim(); guardar(); pintar(); });
    const sal = $("#aSaldo", v);
    if (sal) sal.addEventListener("change", () => { D.ajustes.saldoInicial = num(sal.value); guardar(); });
    v.querySelectorAll("#aPeriodo button").forEach((b) => b.addEventListener("click", () => { D.ajustes.periodo = b.dataset.v; desplaz = 0; guardar(); pintar(); }));
    v.querySelectorAll("[data-quitarcat]").forEach((b) => b.addEventListener("click", () => {
      const c = D.categorias.gasto[+b.dataset.quitarcat];
      if (!confirm(`¿Quitar la categoría "${c}"? Los movimientos que ya la usan no se borran.`)) return;
      D.categorias.gasto.splice(+b.dataset.quitarcat, 1); delete D.topes[c]; guardar(); pintar();
    }));
    const arch = $("#archivoResp", v);
    if (arch) arch.addEventListener("change", () => arch.files[0] && restaurar(arch.files[0]));
  }

  function accion(a) {
    if (a === "prev") { desplaz--; pintar(); }
    else if (a === "next") { desplaz++; pintar(); }
    else if (a === "respaldar") respaldar();
    else if (a === "restaurar") $("#archivoResp").click();
    else if (a === "comentar") comentar();
    else if (a === "instalar") ayudaInstalar(true);
    else if (a === "agregarcat") {
      const c = $("#nuevaCat").value.trim();
      if (c && !D.categorias.gasto.includes(c)) { D.categorias.gasto.splice(D.categorias.gasto.length - 1, 0, c); guardar(); pintar(); }
    } else if (a === "borrartodo") {
      if (confirm("¿Seguro? Se borra todo lo de este teléfono y no se puede deshacer. Si quieres, primero guarda un respaldo.")) {
        D = nuevo(); D.vistoBienvenida = true; guardar(); tab = "inicio"; desplaz = 0;
        $('.tabs [data-tab="inicio"]').click();
      }
    }
  }

  // ---------- Agregar / editar movimiento ----------
  const dlg = $("#dlg");
  function abrir(html) { dlg.innerHTML = `<div class="dlg-cuerpo">${html}</div>`; dlg.showModal(); }
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  function editarMov(m) {
    const ed = m ? Object.assign({}, m) : { tipo: "gasto", monto: "", cat: "", nota: "", fecha: hoyISO(), medio: "" };
    function html() {
      const cats = ed.tipo === "gasto" ? D.categorias.gasto : D.categorias.ingreso;
      return `<h2>${m ? "Cambiar movimiento" : "Anotar movimiento"}</h2>
      <div class="seg" id="mTipo" style="margin-top:10px">
        <button data-v="gasto" class="${ed.tipo === "gasto" ? "on" : ""}">Gasto</button>
        <button data-v="ingreso" class="${ed.tipo === "ingreso" ? "on" : ""}">Ingreso</button></div>
      <label class="campo">Monto</label>
      <input type="number" inputmode="decimal" id="mMonto" class="montoGrande" placeholder="$0" value="${ed.monto}">
      <label class="campo">Categoría</label>
      <div class="chips" id="mCat">${cats.map((c) => `<button class="chip ${ed.cat === c ? "on" : ""}" data-v="${esc(c)}">${esc(c)}</button>`).join("")}</div>
      <label class="campo">¿En qué? (opcional)</label>
      <input type="text" id="mNota" placeholder="Ej. tacos con amigos" value="${esc(ed.nota)}" maxlength="80">
      ${ed.tipo === "gasto" ? `<label class="campo">¿Cómo pagaste? (opcional)</label>
      <div class="chips" id="mMedio">${MEDIOS.map((c) => `<button class="chip ${ed.medio === c ? "on" : ""}" data-v="${c}">${c}</button>`).join("")}</div>` : ""}
      <label class="campo">Fecha</label>
      <input type="date" id="mFecha" value="${ed.fecha}">
      <p id="mError" class="nota-barra rojo"></p>
      <button class="btn" id="mGuardar">Guardar</button>
      ${m ? `<button class="btn peligro" id="mBorrar">Borrar</button>` : ""}
      <button class="btn sec" id="mCancelar">Cancelar</button>`;
    }
    function leer() {
      ed.monto = $("#mMonto").value; ed.nota = $("#mNota").value; ed.fecha = $("#mFecha").value || hoyISO();
    }
    function montar() {
      abrir(html());
      dlg.querySelectorAll("#mTipo button").forEach((b) => b.addEventListener("click", () => { leer(); if (ed.tipo !== b.dataset.v) { ed.tipo = b.dataset.v; ed.cat = ""; } montar(); }));
      dlg.querySelectorAll("#mCat .chip").forEach((b) => b.addEventListener("click", () => {
        ed.cat = b.dataset.v; dlg.querySelectorAll("#mCat .chip").forEach((x) => x.classList.toggle("on", x === b));
      }));
      dlg.querySelectorAll("#mMedio .chip").forEach((b) => b.addEventListener("click", () => {
        ed.medio = ed.medio === b.dataset.v ? "" : b.dataset.v;
        dlg.querySelectorAll("#mMedio .chip").forEach((x) => x.classList.toggle("on", x.dataset.v === ed.medio));
      }));
      $("#mGuardar").addEventListener("click", () => {
        leer();
        const monto = num(ed.monto);
        if (!(monto > 0)) { $("#mError").textContent = "Escribe un monto mayor a cero."; return; }
        if (!ed.cat) { $("#mError").textContent = "Elige una categoría."; return; }
        const reg = { id: m ? m.id : id(), tipo: ed.tipo, monto, cat: ed.cat, nota: ed.nota.trim(), fecha: ed.fecha,
          medio: ed.tipo === "gasto" ? ed.medio : "", creado: m ? m.creado : new Date().toISOString() };
        if (m) D.movs[D.movs.findIndex((x) => x.id === m.id)] = reg; else D.movs.push(reg);
        guardar(); dlg.close(); pintar();
        if (!m) avisoRapido(ed.tipo === "gasto" ? "Gasto guardado ✓" : "Ingreso guardado ✓");
      });
      const bor = $("#mBorrar");
      if (bor) bor.addEventListener("click", () => {
        if (!confirm("¿Borrar este movimiento?")) return;
        D.movs = D.movs.filter((x) => x.id !== m.id); guardar(); dlg.close(); pintar();
      });
      $("#mCancelar").addEventListener("click", () => dlg.close());
      if (!m) setTimeout(() => $("#mMonto") && $("#mMonto").focus(), 50);
    }
    montar();
  }

  // ---------- Respaldo ----------
  async function respaldar() {
    const nombre = "respaldo-cuentas-claras-" + hoyISO() + ".json";
    const blob = new Blob([JSON.stringify(D, null, 1)], { type: "application/json" });
    const file = new File([blob], nombre, { type: "application/json" });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Respaldo Cuentas Claras" });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      }
      D.ultimoRespaldo = new Date().toISOString(); guardar(); pintar();
      avisoRapido("Respaldo listo ✓");
    } catch (e) { if (e && e.name !== "AbortError") alert("No se pudo guardar el respaldo: " + e.message); }
  }
  function restaurar(f) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        if (!d || d.v !== 1 || !Array.isArray(d.movs)) throw new Error("no es un respaldo de Cuentas Claras");
        if (!confirm(`Este respaldo tiene ${d.movs.length} movimientos. Va a reemplazar lo que hay ahora en este teléfono. ¿Continuar?`)) return;
        D = Object.assign(nuevo(), d); D.vistoBienvenida = true; guardar(); pintar(); avisoRapido("Respaldo recuperado ✓");
      } catch (e) { alert("Ese archivo no sirve: " + e.message); }
    };
    r.readAsText(f);
  }

  // ---------- Comentarios ----------
  function comentar() {
    let estrellas = 0;
    abrir(`<h2>Tus comentarios</h2>
      <p class="ayuda">¿Qué tal te funciona? Se manda por WhatsApp; no se envía ningún dato de tus gastos.</p>
      <div class="estrellas" id="cEst">${[1, 2, 3, 4, 5].map((n) => `<button data-n="${n}" aria-label="${n} estrellas">⭐</button>`).join("")}</div>
      <label class="campo">¿Qué te gustó?</label><textarea id="cBien" placeholder="Opcional"></textarea>
      <label class="campo">¿Qué no entendiste, falló o le falta?</label><textarea id="cMal" placeholder="Opcional"></textarea>
      <button class="btn" id="cWa">Enviar por WhatsApp</button>
      ${CFG.correoComentarios ? `<button class="btn sec" id="cMail">Enviar por correo</button>` : ""}
      <button class="btn sec" id="cCancel">Cancelar</button>`);
    dlg.querySelectorAll("#cEst button").forEach((b) => b.addEventListener("click", () => {
      estrellas = +b.dataset.n; dlg.querySelectorAll("#cEst button").forEach((x) => x.classList.toggle("on", +x.dataset.n <= estrellas));
    }));
    function texto() {
      const disp = /iPhone|iPad/.test(navigator.userAgent) ? "iPhone" : /Android/.test(navigator.userAgent) ? "Android" : "Computadora";
      const inst = esInstalada() ? "instalada" : "en navegador";
      return `Comentarios Cuentas Claras v${CFG.version} (${disp}, ${inst}, ${D.movs.length} movimientos)\n` +
        `Calificación: ${estrellas ? "⭐".repeat(estrellas) : "sin calificar"}\n` +
        `Me gustó: ${$("#cBien").value.trim() || "-"}\nMejorar: ${$("#cMal").value.trim() || "-"}`;
    }
    $("#cWa").addEventListener("click", () => {
      const n = (CFG.whatsappComentarios || "").replace(/\D/g, "");
      window.open(`https://wa.me/${n}?text=${encodeURIComponent(texto())}`, "_blank");
      dlg.close();
    });
    const mail = $("#cMail");
    if (mail) mail.addEventListener("click", () => {
      location.href = `mailto:${CFG.correoComentarios}?subject=${encodeURIComponent("Comentarios Cuentas Claras")}&body=${encodeURIComponent(texto())}`;
      dlg.close();
    });
    $("#cCancel").addEventListener("click", () => dlg.close());
  }

  // ---------- Instalación ----------
  const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const esInstalada = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  let promptInstalar = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); promptInstalar = e; pintarAvisos(); });
  window.addEventListener("appinstalled", () => { promptInstalar = null; pintarAvisos(); });

  function ayudaInstalar(forzar) {
    if (promptInstalar && !forzar) { promptInstalar.prompt(); promptInstalar.userChoice.finally(() => { promptInstalar = null; pintarAvisos(); }); return; }
    if (promptInstalar) { promptInstalar.prompt(); return; }
    const ios = `<p><b>En iPhone (Safari):</b></p><ol class="pasos">
        <li>Abre esta página en <b>Safari</b> (no en Chrome ni dentro de WhatsApp).</li>
        <li>Toca el botón <b>Compartir</b> (el cuadrito con flecha hacia arriba ⬆️).</li>
        <li>Baja y toca <b>"Agregar a inicio"</b>.</li>
        <li>Toca <b>Agregar</b>. Aparece el ícono 💲 en tu pantalla.</li></ol>`;
    const andr = `<p><b>En Android (Chrome):</b></p><ol class="pasos">
        <li>Abre esta página en <b>Chrome</b>.</li>
        <li>Toca los <b>tres puntitos ⋮</b> arriba a la derecha.</li>
        <li>Toca <b>"Instalar app"</b> o <b>"Agregar a pantalla principal"</b>.</li></ol>`;
    const pc = `<p><b>En computadora (Chrome o Edge):</b></p><ol class="pasos">
        <li>En la barra de dirección, toca el ícono de <b>instalar</b> (una pantallita con flecha).</li>
        <li>O menú ⋮ → <b>"Instalar Cuentas Claras"</b>.</li></ol>`;
    const ua = navigator.userAgent;
    const orden = esIOS ? [ios, andr, pc] : /Android/.test(ua) ? [andr, ios, pc] : [pc, ios, andr];
    abrir(`<h2>Instalar Cuentas Claras</h2>
      <p class="ayuda">Queda como una app más: con ícono, pantalla completa y funciona sin internet.</p>
      ${esInstalada() ? `<p>✅ Ya la tienes instalada.</p>` : ""}
      ${orden.join("")}
      <button class="btn" id="iOk">Entendido</button>`);
    $("#iOk").addEventListener("click", () => dlg.close());
  }

  // ---------- Avisos (bienvenida, instalar, actualización, respaldo) ----------
  let hayActualizacion = null, cerrados = {};
  function avisoRapido(t) {
    const a = $("#avisos");
    const d = document.createElement("div"); d.className = "aviso"; d.innerHTML = `<div class="info"><span>${esc(t)}</span></div>`;
    a.prepend(d); setTimeout(() => d.remove(), 2200);
  }
  function pintarAvisos() {
    const a = $("#avisos"); let h = "";
    if (hayActualizacion) h += `<div class="aviso"><div class="info"><span>🆕 Hay una versión nueva de la app.</span><button data-av="actualizar">Actualizar</button></div></div>`;
    if (!esInstalada() && !cerrados.instalar && tab === "inicio")
      h += `<div class="aviso"><div class="info"><span>📲 Instálala en tu pantalla de inicio para usarla como app.</span><button data-av="instalar">Cómo</button><button class="cerrar" data-av="x-instalar" aria-label="Cerrar">✕</button></div></div>`;
    const dias = D.ultimoRespaldo ? (Date.now() - new Date(D.ultimoRespaldo)) / 864e5 : (Date.now() - new Date(D.creado)) / 864e5;
    if (D.movs.length >= 5 && dias > 14 && !cerrados.resp)
      h += `<div class="aviso"><div class="alerta"><span>💾 Llevas ${Math.floor(dias)} días sin respaldo.</span><button data-av="respaldar">Respaldar</button><button class="cerrar" data-av="x-resp" aria-label="Cerrar">✕</button></div></div>`;
    a.innerHTML = h;
    a.querySelectorAll("[data-av]").forEach((b) => b.addEventListener("click", () => {
      const v = b.dataset.av;
      if (v === "actualizar") { hayActualizacion.postMessage("actualizar"); }
      else if (v === "instalar") ayudaInstalar(false);
      else if (v === "respaldar") respaldar();
      else if (v.startsWith("x-")) { cerrados[v.slice(2)] = true; pintarAvisos(); }
    }));
  }

  function bienvenida() {
    abrir(`<h2>👋 Bienvenido a Cuentas Claras</h2>
      <p>Una app sencilla para anotar tus gastos y saber cuánto te queda.</p>
      <ol class="pasos">
        <li>Toca <b>+</b> cada vez que gastes o te entre dinero.</li>
        <li>En <b>Topes</b> pon cuánto quieres gastar como máximo en cada cosa.</li>
        <li>En <b>Inicio</b> ves cuánto te queda en la quincena.</li></ol>
      <p class="ayuda">🔒 Tus datos se guardan <b>solo en este teléfono</b>. Nadie más los ve, ni quien hizo la app. Por eso conviene guardar un respaldo de vez en cuando (Ajustes → Respaldo).</p>
      <p class="ayuda">🧪 Es una versión de prueba. En Ajustes hay un botón para mandar comentarios.</p>
      <label class="campo">¿Cómo te llamas? (opcional)</label><input type="text" id="bNombre" placeholder="Ej. Ana">
      <label class="campo">¿Te pagan por quincena o por mes?</label>
      <div class="seg" id="bPer"><button data-v="quincena" class="on">Por quincena</button><button data-v="mes">Por mes</button></div>
      <button class="btn" id="bOk">Empezar</button>`);
    dlg.querySelectorAll("#bPer button").forEach((b) => b.addEventListener("click", () => {
      D.ajustes.periodo = b.dataset.v; dlg.querySelectorAll("#bPer button").forEach((x) => x.classList.toggle("on", x === b));
    }));
    $("#bOk").addEventListener("click", () => {
      D.ajustes.nombre = $("#bNombre").value.trim(); D.vistoBienvenida = true; guardar(); dlg.close(); pintar();
    });
  }

  // ---------- Service worker (offline + actualizaciones) ----------
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").then((reg) => {
      const avisar = (w) => { hayActualizacion = w; pintarAvisos(); };
      if (reg.waiting && navigator.serviceWorker.controller) avisar(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        w && w.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) avisar(w);
        });
      });
      // Revisa si hay versión nueva al abrir y cada vez que se regresa a la app
      document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
    let recargando = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!recargando) { recargando = true; location.reload(); } });
  }
  // Pide al navegador que no borre los datos por falta de espacio
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  pintar();
  if (!D.vistoBienvenida) bienvenida();
})();
