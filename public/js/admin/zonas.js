let registros = [];
let editando = null;

async function iniciarPagina() {
  elemento("formulario").onsubmit = guardar;
  elemento("cancelar").onclick = limpiarFormulario;
  await pintar();
}

async function guardar(e) {
  e.preventDefault();
  try {
    const datos = { nombre: elemento("nombre").value.trim(), tarifa: Number(elemento("extra").value) };
    if (!(datos.tarifa >= 0)) throw new Error("La tarifa no es válida");
    if (editando) await guardarDocumento("zonas_delivery", editando.id, datos);
    else await guardarDocumento("zonas_delivery", null, { ...datos, activo: true });
    limpiarFormulario();
    await pintar();
    mostrarMensaje("Zona guardada");
  } catch (error) { mostrarError(error); }
}

async function pintar() {
  registros = await listar("zonas_delivery");
  elemento("lista").innerHTML = registros.map(x => `<tr>
    <td>${limpiar(x.nombre)}</td><td>${dinero(x.tarifa)}</td>
    <td><button class="btn btn-sm btn-outline-success" onclick="editar('${x.id}')">Editar</button>
    <button class="btn btn-sm btn-outline-secondary" onclick="cambiarActivo('${x.id}')">${x.activo ? "Desactivar" : "Activar"}</button>
    <button class="btn btn-sm btn-outline-danger" onclick="eliminar('${x.id}')">Eliminar</button></td></tr>`).join("");
}

function editar(id) {
  const x = registros.find(r => r.id === id);
  editando = x;
  elemento("nombre").value = x.nombre;
  elemento("extra").value = x.tarifa;
  elemento("boton").textContent = "Guardar cambios";
  elemento("cancelar").hidden = false;
  scrollTo(0, 0);
}

function limpiarFormulario() {
  editando = null;
  elemento("formulario").reset();
  elemento("boton").textContent = "Agregar";
  elemento("cancelar").hidden = true;
}

async function cambiarActivo(id) {
  const registro = registros.find(x => x.id === id);
  try { await guardarDocumento("zonas_delivery", id, { activo: !registro.activo }); await pintar(); }
  catch (error) { mostrarError(error); }
}

async function eliminar(id) {
  if (!confirm("¿Eliminar de forma definitiva?")) return;
  try { await eliminarDocumento("zonas_delivery", id); await pintar(); mostrarMensaje("Eliminado"); }
  catch (error) { mostrarError(error); }
}
protegerPagina(["administrador"]);