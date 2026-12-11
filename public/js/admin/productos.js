let productos = [];
let editando = null;

async function iniciarPagina() {
  const categorias = await listarCategorias();
  elemento("categoria").innerHTML = categorias.filter(c => c.activo)
    .map(c => `<option value="${c.id}">${limpiar(c.nombre)}</option>`).join("");
  elemento("tipo").onchange = ajustarCampos;
  elemento("limpiar").onclick = limpiarFormulario;
  elemento("formulario").onsubmit = guardar;
  ajustarCampos();
  await pintar();
}

function ajustarCampos() {
  const tipo = editando ? editando.tipo : elemento("tipo").value;
  elemento("texto-fecha").textContent = tipo === "fresco" ? "Fecha de captura" : "Fecha de caducidad";
  elemento("campos-lote").hidden = editando !== null;
}

async function pintar() {
  productos = await listarProductos();
  elemento("lista").innerHTML = productos.map(p => `<tr>
    <td>${limpiar(p.nombre)}${p.activo ? "" : " (inactivo)"}</td>
    <td><span class="semaforo ${p.calcularEstado()}">${p.etiquetaEstado()}</span></td>
    <td>${p.calcularEstado() === "vencido" ? "No se vende" : dinero(p.calcularPrecio())}</td>
    <td>${p.stock_actual} ${limpiar(p.unidad)}</td>
    <td><button class="btn btn-sm btn-outline-success" onclick="editar('${p.id}')">Editar</button>
    <button class="btn btn-sm btn-outline-secondary" onclick="nuevoLote('${p.id}')">Nuevo ingreso</button>
    <button class="btn btn-sm btn-outline-secondary" onclick="corregirStock('${p.id}')">Ajustar libras</button>
    <button class="btn btn-sm btn-outline-danger" onclick="eliminar('${p.id}')">Eliminar</button></td></tr>`).join("");
}

function editar(id) {
  editando = productos.find(p => p.id === id);
  elemento("titulo-formulario").textContent = "Editar producto";
  elemento("nombre").value = editando.nombre;
  elemento("descripcion").value = editando.descripcion || "";
  elemento("precio").value = editando.precio;
  elemento("unidad").value = editando.unidad;
  elemento("categoria").value = editando.categoria_id;
  elemento("activo").checked = editando.activo;
  ajustarCampos();
  scrollTo(0, 0);
}

function limpiarFormulario() {
  editando = null;
  elemento("formulario").reset();
  elemento("titulo-formulario").textContent = "Nuevo producto";
  ajustarCampos();
}

async function guardar(e) {
  e.preventDefault();
  try {
    const tipo = editando ? editando.tipo : elemento("tipo").value;
    const datos = {
      nombre: elemento("nombre").value.trim(), descripcion: elemento("descripcion").value.trim(),
      precio: Number(elemento("precio").value), unidad: elemento("unidad").value.trim(), 
      categoria_id: elemento("categoria").value, activo: elemento("activo").checked
    };
    if (!editando) {
      const fecha = elemento("fecha").value;
      const stock = Number(elemento("stock").value);
      if (!fecha || !cantidadValida(stock)) throw new Error("Revisa la fecha y las libras");
      if (tipo === "fresco" && fecha > fechaATexto(new Date())) throw new Error("La captura no puede ser futura");
      Object.assign(datos, { tipo, stock_actual: stock, imagen_url: null,
        [tipo === "fresco" ? "fecha_captura" : "fecha_caducidad"]: fecha });
    }
    const archivo = elemento("imagen").files[0];
    if (archivo) datos.imagen_url = await subirImagen(archivo);

    if (editando) await guardarDocumento("productos", editando.id, datos);
    else await crearProducto(datos);
    limpiarFormulario();
    await pintar();
    mostrarMensaje("Producto guardado");
  } catch (error) { mostrarError(error); }
}

async function nuevoLote(id) {
  const p = productos.find(x => x.id === id);
  const queFecha = p.tipo === "fresco" ? "captura" : "caducidad";
  const fecha = prompt(`Fecha de ${queFecha} del lote nuevo (AAAA-MM-DD). Lo que queda del lote anterior se da de baja.`);
  if (!fecha) return;
  const cantidad = Number(prompt("Cantidad del lote nuevo"));
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(fecha) && !isNaN(Date.parse(fecha))
    && !(p.tipo === "fresco" && fecha > fechaATexto(new Date()));
  if (!valida || !cantidadValida(cantidad)) {
    mostrarMensaje("Fecha o cantidad no válida (usa múltiplos de 0.5)", "warning");
    return;
  }
  if (fecha === fechaDeLote(p)) {
    mostrarMensaje("Esa es la fecha del lote actual", "warning");
    return;
  }
  try { await registrarLote(id, fecha, cantidad); await pintar(); }
  catch (error) { mostrarError(error); }
}

async function corregirStock(id) {
  const p = productos.find(x => x.id === id);
  const nuevo = Number(prompt("Libras reales de " + p.nombre + " (ahora el sistema tiene " + p.stock_actual + ")"));
  if (!(nuevo >= 0) || (nuevo * 2) % 1 !== 0) {
    mostrarMensaje("Cantidad no válida (usa múltiplos de 0.5)", "warning");
    return;
  }
  try { await ajustarStock(id, nuevo); await pintar(); mostrarMensaje("Libras ajustadas"); }
  catch (error) { mostrarError(error); }
}

// Los pedidos ya hechos guardan una copia del nombre y del precio, por eso no se dañan
async function eliminar(id) {
  const p = productos.find(x => x.id === id);
  if (!confirm("¿Eliminar " + p.nombre + "? Si solo quieres ocultarlo, mejor desmarca Activo al editarlo.")) return;
  try { await eliminarDocumento("productos", id); await pintar(); mostrarMensaje("Producto eliminado"); }
  catch (error) { mostrarError(error); }
}
protegerPagina(["administrador"]);