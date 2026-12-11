async function iniciarPagina() {
  const productos = (await listarProductos()).filter(p => p.activo && p.stock_actual > 0);

  elemento("alertas").innerHTML = productos
    .filter(p => p.calcularEstado() !== "verde")
    .map(p => `<div class="mb-2"><span class="semaforo ${p.calcularEstado()}">${p.etiquetaEstado()}</span>
      ${limpiar(p.nombre)}: ${p.stock_actual} ${limpiar(p.unidad)}</div>`).join("")
    || "<p>Todo el inventario está en verde.</p>";

  const pocas = productos.filter(p => p.stock_actual <= 5);
  if (pocas.length) elemento("alertas").innerHTML += "<h2 class='h5 mt-3'>Quedan pocas libras</h2>" +
    pocas.map(p => `<div class="mb-1">${limpiar(p.nombre)}: ${p.stock_actual} ${limpiar(p.unidad)}</div>`).join("");

  escucharTodosLosPedidos(pedidos => {
    const entregados = pedidos.filter(p => p.estado === "entregado");
    const ventas = entregados.reduce((suma, p) => suma + p.total, 0);
    // Libras vendidas con descuento: producto que se vendió antes de perderse
    const rescatados = entregados.flatMap(p => p.detalles)
      .filter(d => d.frescura !== "verde").reduce((suma, d) => suma + d.cantidad, 0);
    const datos = [
      ["Pedidos pendientes", pedidos.filter(p => p.estado === "pendiente").length],
      ["Pedidos entregados", entregados.length],
      ["Ventas entregadas (con envío)", dinero(ventas)],
      ["Libras vendidas con descuento", rescatados]
    ];
    elemento("metricas").innerHTML = datos.map(([texto, valor]) =>
      `<div class="tarjeta"><small>${texto}</small><h2>${valor}</h2></div>`).join("");
  });
}
protegerPagina(["administrador"]);