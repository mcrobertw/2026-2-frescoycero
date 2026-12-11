let repartidores = [];

async function iniciarPagina() {
  repartidores = (await listarUsuarios()).filter(u => u.rol === "repartidor" && u.activo);
  escucharTodosLosPedidos(pintar);
}

function controles(p) {
  // Las opciones salen del patrón State. El administrador también puede marcar "entregado" (queda registrado en el historial)
  const opciones = ESTADOS[p.estado].siguientes[p.tipo];
  if (!opciones.length) return "";
  let html = "";
  if (opciones.includes("en_camino")) {
    html += `<select id="repartidor-${p.id}" class="form-select mb-2"><option value="">Elegir repartidor</option>` +
      repartidores.map(r => `<option value="${r.id}">${limpiar(r.nombre + " " + r.apellido)}</option>`).join("") + "</select>";
  }
  return html + opciones.map(estado => `<button class="btn btn-sm me-2 ${estado === "cancelado" ? "btn-outline-danger" : "btn-success"}"
    onclick="cambiar('${p.id}', '${estado}')">Pasar a: ${ESTADOS[estado].texto}</button>`).join("");
}

function pintar(pedidos) {
  elemento("lista").innerHTML = pedidos.map(p => {
    const correcto = String(p.comprobante_url).startsWith("https://res.cloudinary.com/");
    const suma = p.detalles.reduce((s, d) => s + d.precio_unitario * d.cantidad, 0);
    const descuadre = Math.abs(suma + p.tarifa_envio - p.total) > 0.011;
    return `<article class="tarjeta mb-3">
      <p><strong>${limpiar(p.cliente_nombre)}</strong> · ${new Date(p.fecha_creacion).toLocaleString("es-EC")} ${etiquetaEstado(p.estado)}</p>
      ${descuadre ? '<div class="alert alert-danger">El total no coincide con los productos</div>' : ""}
      ${resumenPedido(p)}
      ${correcto ? `<p><a href="${limpiar(p.comprobante_url)}" target="_blank" rel="noopener">Ver comprobante</a></p>` : ""}
      ${controles(p)}</article>`;
  }).join("") || "<p>No hay pedidos.</p>";
}

async function cambiar(id, estado) {
  if (!confirm("¿Cambiar el pedido a " + ESTADOS[estado].texto + "?")) return;
  const selector = elemento("repartidor-" + id);
  try {
    await cambiarEstado(id, estado, "", selector ? selector.value : null);
    mostrarMensaje("Estado actualizado");
  } catch (error) { mostrarError(error); }
}
protegerPagina(["administrador"]);