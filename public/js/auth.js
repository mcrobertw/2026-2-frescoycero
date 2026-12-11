const NOMBRE_LOCAL = "Fresco y Cero";
const WHATSAPP = "+593980092101";

// Sesión, menú y funciones de ayuda para las pantallas
let usuarioActual = null;
const PEZ = '<svg viewBox="0 0 130 64" class="pez" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M8 32C26 6 74 2 98 32C74 62 26 58 8 32Z"/><path d="M98 32L124 12L117 32L124 52Z"/><path d="M50 12C58 0 72 2 80 14"/><path d="M50 52C58 62 70 62 78 52"/><path d="M40 20C46 28 46 36 40 44"/><circle cx="24" cy="29" r="2.6" fill="currentColor"/><path d="M62 24Q68 32 62 40M76 25Q82 32 76 39"/></svg>';

// Evita que un texto escrito por un usuario se ejecute como HTML
function limpiar(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function dinero(valor) { return "$" + Number(valor).toFixed(2); }
function elemento(id) { return document.getElementById(id); }

function mostrarMensaje(texto, tipo = "success") {
  const caja = document.createElement("div");
  caja.className = "mensaje alert alert-" + tipo;
  caja.textContent = texto;
  document.body.appendChild(caja);
  setTimeout(() => caja.remove(), 4000);
}
function mostrarError(error) {
  console.error(error);
  mostrarMensaje(error.message, "danger");
}

function pintarPie() {
  if (elemento("pie-local")) return;
  const pie = document.createElement("footer");
  pie.id = "pie-local";
  pie.innerHTML = `<strong>${NOMBRE_LOCAL}</strong> · Lunes a sábado, 7:00 a 17:00 · (Playita Mía - Redondel del Pescador)`;
  document.body.appendChild(pie);
  const wa = document.createElement("a");
  wa.id = "boton-whatsapp";
  wa.href = "https://wa.me/" + WHATSAPP + "?text=" + encodeURIComponent("Hola, tengo una consulta en " + NOMBRE_LOCAL);
  wa.target = "_blank";
  wa.rel = "noopener";
  wa.textContent = "WhatsApp";
  document.body.appendChild(wa);
}

function pintarMenu() {
  const enPanel = location.pathname.startsWith("/admin");
  const enlaces = usuarioActual.enlacesMenu(enPanel)
    .map(([texto, url]) => `<a href="${url}" class="${location.pathname === url ? "activo" : ""}">${texto}</a>`).join("");
  elemento("menu").innerHTML = `<strong>${PEZ} Fresco y Cero</strong><nav>${enlaces}</nav>
    <span>${limpiar(usuarioActual.nombre)} <button id="salir" class="btn btn-sm btn-light">Salir</button></span>`;
  elemento("salir").onclick = cerrarSesion;
  pintarPie();
}

async function cerrarSesion() {
  await auth.signOut();
  location.href = "/login.html";
}

// Cada página define su propia función iniciarPagina()
function protegerPagina(rolesPermitidos) {
  const dejarDeEscuchar = auth.onAuthStateChanged(async user => {
    dejarDeEscuchar();
    if (!user) { location.href = "/login.html"; return; }
    try {
      usuarioActual = await obtenerUsuario(user.uid);
      if (!usuarioActual || !usuarioActual.activo) {
        alert("Tu cuenta no está activa");
        await cerrarSesion();
        return;
      }
      if (!rolesPermitidos.includes(usuarioActual.rol)) {
        location.href = usuarioActual.paginaInicio(); // polimorfismo
        return;
      }
      pintarMenu();
      await iniciarPagina();
    } catch (error) { mostrarError(error); }
  });
}

// Atajo del panel. Es solo comodidad: la seguridad está en firestore.rules
document.addEventListener("keydown", e => {
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a" && usuarioActual?.rol === "administrador") {
    e.preventDefault();
    location.href = "/admin/dashboard.html";
  }
});

// Carrito (se guarda en el navegador: solo id y cantidad)
const claveCarrito = () => "carrito_" + usuarioActual.id;
function leerCarrito() {
  try { return JSON.parse(localStorage.getItem(claveCarrito())) || {}; } catch (e) { return {}; }
}
function guardarCarrito(carrito) { localStorage.setItem(claveCarrito(), JSON.stringify(carrito)); }

// Calcula las líneas con el precio de HOY según el semáforo
async function armarCarrito() {
  const productos = await listarProductos();
  const detalles = [];
  const problemas = [];
  for (const [id, cantidad] of Object.entries(leerCarrito())) {
    const p = productos.find(x => x.id === id);
    if (!p || !p.sePuedeVender() || cantidad > p.stock_actual) {
      problemas.push({ id, nombre: p ? p.nombre : "Producto eliminado" });
      continue;
    }
    const precio = p.calcularPrecio();
    detalles.push({
      producto_id: id, nombre_producto: p.nombre, unidad: p.unidad, cantidad,
      precio_unitario: precio, subtotal: redondear(precio * cantidad),
      frescura: p.calcularEstado(), etiqueta: p.etiquetaEstado()
    });
  }
  const subtotal = redondear(detalles.reduce((suma, d) => suma + d.subtotal, 0));
  return { detalles, problemas, subtotal };
}

// Texto común de un pedido (lo usan cliente, admin y repartidor)
function resumenPedido(p) {
  const lineas = p.detalles.map(d =>
    `<li>${Number(d.cantidad)} ${limpiar(d.unidad)} de ${limpiar(d.nombre_producto)}${d.etiqueta ? " (" + limpiar(d.etiqueta) + ")" : ""} a ${dinero(d.precio_unitario)}</li>`).join("");
  return `<p><strong>Fresco y Cero</strong></p><ul>${lineas}</ul>
    <p>Envío: ${dinero(p.tarifa_envio)} · <strong>Total: ${dinero(p.total)}</strong> · ${limpiar(p.forma_pago)}<br>
    ${p.tipo === "delivery" ? limpiar(p.direccion_entrega) : "Retiro en el local"}
    ${p.notas ? "<br>Nota: " + limpiar(p.notas) : ""}</p>`;
}
function etiquetaEstado(estado) { return `<span class="badge bg-success">${ESTADOS[estado].texto}</span>`; }