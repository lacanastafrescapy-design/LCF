/**
 * Marcador "LCF Facturar" para el sistema gratuito e-Kuatia'i de la DNIT.
 *
 * e-Kuatia'i no deja que su página hable con otros sitios (CSP connect-src 'self'), así que el
 * marcador abre una ventanita de la app y se pasan los datos con postMessage, que la CSP no
 * bloquea. La sesión de la app (y sus permisos) quedan en la ventanita: el marcador no guarda
 * claves ni tokens.
 *
 * - En "Emitir DTE": la ventanita muestra los pedidos sin factura; al elegir uno, el marcador
 *   llena receptor, renglones (5 % / 10 %) y pago por transferencia. El dueño revisa y emite.
 * - En cualquier otra página: busca en "DTEs Emitidos" la factura recién emitida (mismo RUC y
 *   total, hoy), toma su PDF y se lo pasa a la ventanita, que la guarda y la sube a Drive.
 *
 * El código va en un string porque el navegador lo ejecuta tal cual desde el marcador.
 * Sin comentarios de línea adentro: se junta en una sola línea.
 */
export { ORIGEN_EKUATIA } from "./origen";

const FUENTE = String.raw`
(async (APP) => {
  const E = "https://ekuatia.set.gov.py";
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const aviso = (t, error) => {
    let d = document.getElementById("lcf-aviso");
    if (!d) {
      d = document.createElement("div");
      d.id = "lcf-aviso";
      d.style.cssText = "position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:2147483647;color:#fff;padding:12px 18px;border-radius:12px;font:16px/1.35 system-ui,sans-serif;max-width:92%;box-shadow:0 4px 18px rgba(0,0,0,.3)";
      document.body.appendChild(d);
    }
    d.style.background = error ? "#9f1239" : "#153d1b";
    d.textContent = t;
  };
  if (location.origin !== E) { alert("Abrí e-Kuatia'i (ekuatia.set.gov.py) y tocá LCF Facturar ahí."); return; }
  const guardado = () => {
    try {
      const g = JSON.parse(sessionStorage.getItem("lcf-factura") || "null");
      if (g && Date.now() - g.desde < 60 * 60 * 1000) return g;
    } catch (e) {}
    sessionStorage.removeItem("lcf-factura");
    return null;
  };
  const ventana = (modo) => {
    const w = window.open(APP + "/facturas/ekuatia?modo=" + modo, "lcf-ekuatia", "width=520,height=760");
    if (!w) aviso("Chrome bloqueó la ventana de La Canasta Fresca. Permití las ventanas emergentes para este sitio y tocá de nuevo.", true);
    return w;
  };
  const escuchar = (w, tipo) => new Promise((res) => {
    const f = (e) => {
      if (e.origin !== APP || e.source !== w || !e.data || e.data.lcf !== tipo) return;
      removeEventListener("message", f);
      res(e.data);
    };
    addEventListener("message", f);
  });
  const ui = (modelo, i) => {
    const s = [...document.querySelectorAll('.ui-select-container[ng-model="' + modelo + '"]')][i || 0];
    return s && angular.element(s).controller("uiSelect");
  };
  const elegir = (modelo, prueba, i) => {
    const c = ui(modelo, i);
    const op = c && (c.items || []).find(prueba);
    if (!op) throw new Error("No encontré la opción de " + modelo);
    if (c.selected === op) return;
    c.select(op);
    try { angular.element(c.$element).scope().$apply(); } catch (e) {}
  };
  const poner = (el, v) => {
    el.focus();
    el.value = v;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.blur();
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  };
  const campo = (modelo, i) => [...document.querySelectorAll('[ng-model="' + modelo + '"]')][i || 0];
  const esperarCampo = async (modelo, i) => {
    for (let k = 0; k < 50; k++) { const c = campo(modelo, i); if (c) return c; await espera(100); }
    throw new Error("La página de e-Kuatia'i no terminó de cargar.");
  };
  const p = location.pathname;

  if (p.indexOf("/ekuatiai/emitir") === 0) {
    const w = ventana("llenar");
    if (!w) return;
    aviso("Elegí el pedido en la ventana de La Canasta Fresca…");
    const { factura: f } = await escuchar(w, "llenar");
    try {
      aviso("Llenando la factura de " + f.nombre + "…");
      await esperarCampo("emitir.datos.rucReceptor");
      elegir("emitir.datos.selectedNaturalezaReceptor", (o) => o.valor === "Contribuyente");
      elegir("emitir.datos.selectedTipoOperacion", (o) => o.valor === (f.ruc.indexOf("80") === 0 ? "B2B" : "B2C"));
      await espera(300);
      poner(await esperarCampo("emitir.datos.rucReceptor"), f.ruc);
      await espera(400);
      poner(campo("emitir.datos.digitoverificador"), f.dv);
      let receptor = "";
      for (let i = 0; i < 25 && !receptor; i++) { await espera(300); receptor = (campo("emitir.datos.razonSocial") || {}).value || ""; }
      if (!receptor) throw new Error("La DNIT no devolvió el nombre de ese RUC. Revisá el RUC del cliente.");
      for (let n = 0; n < f.items.length; n++) {
        if (n > 0 && !campo("row.dDesProSerModel", n)) {
          const b = [...document.querySelectorAll("button")].find((x) => x.getAttribute("ng-click") === "cargarPlantilla()");
          b.click();
        }
        const it = f.items[n];
        poner(await esperarCampo("row.dDesProSerModel", n), it.descripcion);
        poner(campo("row.dCantProSerModel", n), String(it.cantidad));
        poner(campo("row.dPUniProSerModel", n), String(it.precio));
        elegir("row.tasaModel", (o) => o.codigo === String(it.iva), n);
      }
      elegir("row.selectedTipoPago", (o) => o.valor === "Transferencia");
      await espera(300);
      const total = [...document.querySelectorAll('[ng-model="row.dTotOpeItemModel"]')].reduce((s, x) => s + Number(x.value || 0), 0);
      sessionStorage.setItem("lcf-factura", JSON.stringify({ pedido_id: f.pedido_id, cliente_id: f.cliente_id, ruc: f.ruc, total: f.total, receptor, desde: Date.now() }));
      if (total !== f.total) {
        aviso("Ojo: e-Kuatia'i suma " + total.toLocaleString("es-PY") + " y el pedido es " + f.total.toLocaleString("es-PY") + ". Revisá antes de emitir.", true);
      } else {
        aviso("Listo: " + receptor + ", Gs. " + total.toLocaleString("es-PY") + ". Revisá, tocá Previsualizar y Emitir. Después tocá LCF Facturar otra vez para guardar el PDF.");
      }
    } catch (e) {
      aviso("No pude llenar todo: " + e.message + " Completá lo que falte a mano.", true);
    }
    return;
  }

  const f = guardado();
  if (!f) { aviso("Primero andá a Emitir Documento Electrónico y tocá LCF Facturar para llenar la factura.", true); return; }
  if (p.indexOf("/ekuatiai/consulta") !== 0) {
    aviso("Busco la factura emitida…");
    location.href = E + "/ekuatiai/consulta";
    return;
  }
  const w = ventana("guardar");
  if (!w) return;
  aviso("Busco la factura de " + f.receptor + "…");
  const { cdcs } = await escuchar(w, "hola");
  const boton = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Consultar");
  if (boton) { boton.click(); await espera(2500); }
  const hoy = new Date().toLocaleDateString("es-PY", { timeZone: "America/Asuncion", day: "2-digit", month: "2-digit", year: "numeric" });
  const filas = [...document.querySelectorAll("table tr")].slice(1).map((tr) => ({ tr, c: [...tr.querySelectorAll("td")].map((td) => td.textContent.trim()) }));
  const montoDe = (t) => Number(String(t).replace(/[^0-9]/g, ""));
  const numeroDe = (x) => x.c.find((t) => /^\d{3}-\d{3}-\d{7}$/.test(t)) || "";
  const fila = filas
    .filter((x) => x.c.indexOf(f.ruc) >= 0 && x.c.some((t) => /^\d{44}$/.test(t) && (cdcs || []).indexOf(t) < 0) && x.c.some((t) => /Aprobado/i.test(t)) && x.c.some((t) => t.indexOf("PYG") === 0 && montoDe(t) === f.total) && x.c.indexOf(hoy) >= 0)
    .sort((a, b) => (numeroDe(a) < numeroDe(b) ? 1 : -1))[0];
  if (!fila) { w.close(); aviso("No encontré una factura aprobada de hoy para " + f.receptor + " por Gs. " + f.total.toLocaleString("es-PY") + ". Si recién la emitiste, esperá un minuto y tocá de nuevo.", true); return; }
  const cdc = fila.c.find((t) => /^\d{44}$/.test(t));
  const numero = numeroDe(fila);
  const crear = URL.createObjectURL;
  const abrir = window.open;
  let pdf = null;
  URL.createObjectURL = function (b) { if (b && b.type === "application/pdf") pdf = b; return crear.call(URL, b); };
  window.open = function () { return null; };
  try {
    fila.tr.querySelector('button[title="Visualizar"]').click();
    for (let i = 0; i < 40 && !pdf; i++) await espera(250);
  } finally {
    URL.createObjectURL = crear;
    window.open = abrir;
  }
  if (!pdf) { w.close(); aviso("No pude bajar el PDF de la factura " + numero + ". Probá de nuevo.", true); return; }
  aviso("Guardando la factura " + numero + "… tocá Guardar en Drive en la ventana de La Canasta Fresca.");
  w.postMessage({ lcf: "emitida", factura: { ...f, numero, cdc, fecha: hoy.split("/").reverse().join("-") }, pdf }, APP);
  const r = await escuchar(w, "guardada");
  if (r.ok) sessionStorage.removeItem("lcf-factura");
  aviso(r.ok ? "Guardada: " + r.nombre : "No se pudo guardar: " + r.error, !r.ok);
})
`;

/** Código del marcador, listo para el href, apuntando a la app en `origen`. */
export function codigoMarcador(origen: string): string {
  const unaLinea = FUENTE.split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join(" ");
  return `javascript:${encodeURIComponent(`${unaLinea}(${JSON.stringify(origen)});void 0`)}`;
}
