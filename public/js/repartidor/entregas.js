function iniciarPagina() {
  escucharEntregas(usuarioActual.id, pedidos => {
    const pendientes = pedidos.filter(p => p.estado === "en_camino");
    elemento("lista").innerHTML = pendientes.map(p => `<article class="tarjeta mb-3">
      <h2>${limpiar(p.direccion_entrega)}</h2>
      <p>${limpiar(p.cliente_nombre)}</p>${resumenPedido(p)}
      <p><strong>${p.forma_pago === "efectivo" ? "Cobrar " + dinero(p.total) : "No cobrar (transferencia)"}</strong></p>
      <label>Tiempo estimado</label>
      <select class="form-select mb-2" onchange="avisar('${p.id}', this.value)">
        <option value="">Elegir</option>
        ${[5, 10, 15, 20, 30].map(m => `<option value="${m}" ${p.tiempo_estimado === m ? "selected" : ""}>${m} minutos</option>`).join("")}
      </select>
      <button class="btn btn-success w-100" onclick="entregar('${p.id}')">Entregado</button></article>`).join("")
      || "<p>No tienes entregas pendientes.</p>";
  });
}

async function avisar(id, minutos) {
  if (!minutos) return;
  try { await notificarTiempo(id, Number(minutos)); mostrarMensaje("Tiempo enviado"); }
  catch (error) { mostrarError(error); }
}

async function entregar(id) {
  if (!confirm("¿Confirmas que entregaste el pedido?")) return;
  try { await cambiarEstado(id, "entregado"); mostrarMensaje("Entrega confirmada"); }
  catch (error) { mostrarError(error); }
}
protegerPagina(["repartidor", "administrador"]);