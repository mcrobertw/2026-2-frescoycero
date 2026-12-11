let usuarios = [];
let editando = null;

async function iniciarPagina() {
  elemento("formulario").onsubmit = guardar;
  elemento("cancelar").onclick = limpiarFormulario;
  await pintar();
}

async function pintar() {
  usuarios = await listarUsuarios();
  elemento("lista").innerHTML = usuarios.map(u => `<tr>
    <td>${limpiar(u.nombre + " " + u.apellido)}<br><small>${limpiar(u.correo)}</small></td>
    <td>${limpiar(u.rol)}</td>
    <td><button class="btn btn-sm btn-outline-success" onclick="editar('${u.id}')">Editar</button>
    ${u.id === usuarioActual.id ? "(tú)" : `<button class="btn btn-sm btn-outline-secondary"
      onclick="cambiarActivo('${u.id}', ${!u.activo})">${u.activo ? "Desactivar" : "Activar"}</button>`}</td></tr>`).join("");
}

// Al editar no se cambia el correo ni la contraseña. Tu propio rol tampoco se puede cambiar
function editar(id) {
  editando = usuarios.find(u => u.id === id);
  elemento("titulo-formulario").textContent = "Editar usuario";
  elemento("nombre").value = editando.nombre;
  elemento("apellido").value = editando.apellido;
  elemento("correo").value = editando.correo;
  elemento("rol").value = editando.rol;
  elemento("correo").disabled = true;
  elemento("clave").disabled = true;
  elemento("rol").disabled = editando.id === usuarioActual.id;
  elemento("boton").textContent = "Guardar cambios";
  elemento("cancelar").hidden = false;
  scrollTo(0, 0);
}

function limpiarFormulario() {
  editando = null;
  elemento("formulario").reset();
  elemento("titulo-formulario").textContent = "Nuevo usuario";
  elemento("correo").disabled = false;
  elemento("clave").disabled = false;
  elemento("rol").disabled = false;
  elemento("boton").textContent = "Crear";
  elemento("cancelar").hidden = true;
}

async function guardar(e) {
  e.preventDefault();
  if (!editando) { await crear(e); return; }
  const datos = { nombre: elemento("nombre").value.trim(), apellido: elemento("apellido").value.trim() };
  if (editando.id !== usuarioActual.id) datos.rol = elemento("rol").value;
  try {
    await actualizarUsuario(editando.id, datos);
    limpiarFormulario();
    await pintar();
    mostrarMensaje("Usuario actualizado");
  } catch (error) { mostrarError(error); }
}

// Se usa una segunda conexión para que no se cierre la sesión del administrador
async function crear(e) {
  e.preventDefault();
  const correo = elemento("correo").value.trim().toLowerCase();
  const secundaria = firebase.apps.find(a => a.name === "secundaria")
    || firebase.initializeApp(firebaseConfig, "secundaria");
  try {
    await secundaria.auth().setPersistence(firebase.auth.Auth.Persistence.NONE);
    const credencial = await secundaria.auth().createUserWithEmailAndPassword(correo, elemento("clave").value);
    await guardarUsuario(credencial.user.uid, {
      nombre: elemento("nombre").value.trim(), apellido: elemento("apellido").value.trim(),
      correo, rol: elemento("rol").value, activo: true
    });
    await secundaria.auth().signOut();
    limpiarFormulario();
    await pintar();
    mostrarMensaje("Usuario creado");
  } catch (error) { mostrarError(error); }
}

async function cambiarActivo(id, activo) {
  try { await cambiarActivoUsuario(id, activo); await pintar(); }
  catch (error) { mostrarError(error); }
}
protegerPagina(["administrador"]);