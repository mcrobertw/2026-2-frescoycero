// Encapsulamiento: las páginas usan estas funciones y no consultan Firestore directamente

function aLista(snap) { return snap.docs.map(d => ({ id: d.id, ...d.data() })); }

function ordenarPorFecha(lista) {
  return lista.sort((a, b) => b.fecha_creacion.localeCompare(a.fecha_creacion));
}

// ----- Usuarios -----
async function obtenerUsuario(id) {
  const doc = await db.collection("usuarios").doc(id).get();
  return doc.exists ? crearObjetoUsuario(doc.id, doc.data()) : null;
}
async function listarUsuarios() { return aLista(await db.collection("usuarios").get()); }
function guardarUsuario(id, datos) { return db.collection("usuarios").doc(id).set(datos); }
function cambiarActivoUsuario(id, activo) { return db.collection("usuarios").doc(id).update({ activo }); }

// ----- Categorías y zonas -----
async function listar(coleccion) {
  const lista = aLista(await db.collection(coleccion).get());
  return lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
}
const listarCategorias = () => listar("categorias");
const listarZonas = () => listar("zonas_delivery");
function eliminarDocumento(coleccion, id) { return db.collection(coleccion).doc(id).delete(); }
function actualizarUsuario(id, datos) { return db.collection("usuarios").doc(id).update(datos); }
function guardarDocumento(coleccion, id, datos) {
  const ref = id ? db.collection(coleccion).doc(id) : db.collection(coleccion).doc();
  return ref.set(datos, { merge: true });
}

// ----- Productos -----
async function listarProductos() {
  const lista = await listar("productos");
  return lista.map(p => crearObjetoProducto(p.id, p));
}

function datosMovimiento(productoId, tipo, cantidad, motivo) {
  return {
    producto_id: productoId, tipo, cantidad, motivo,
    usuario_id: auth.currentUser.uid, fecha: new Date().toISOString()
  };
}

async function crearProducto(datos) {
  const ref = db.collection("productos").doc();
  const lote = db.batch();
  lote.set(ref, datos);
  lote.set(db.collection("movimientos_stock").doc(),
    datosMovimiento(ref.id, "entrada", datos.stock_actual, "Producto nuevo"));
  await lote.commit();
}

// La fecha que identifica al lote actual
function fechaDeLote(p) { return p.tipo === "empacado" ? p.fecha_caducidad : p.fecha_captura; }

// Un lote nuevo reemplaza al anterior; lo que sobraba se da de baja
async function registrarLote(productoId, fecha, cantidad) {
  const ref = db.collection("productos").doc(productoId);
  await db.runTransaction(async t => {
    const p = (await t.get(ref)).data();
    const campo = p.tipo === "empacado" ? "fecha_caducidad" : "fecha_captura";
    if (p.stock_actual > 0) {
      t.set(db.collection("movimientos_stock").doc(),
        datosMovimiento(productoId, "baja", p.stock_actual, "Cambio de lote"));
    }
    t.update(ref, { [campo]: fecha, stock_actual: cantidad });
    t.set(db.collection("movimientos_stock").doc(),
      datosMovimiento(productoId, "entrada", cantidad, "Lote nuevo"));
  });
}

// Corrige el stock cuando lo contado no coincide con el sistema
async function ajustarStock(productoId, nuevoStock) {
  const ref = db.collection("productos").doc(productoId);
  await db.runTransaction(async t => {
    const doc = await t.get(ref);
    if (!doc.exists) throw new Error("El producto ya no existe");
    const antes = doc.data().stock_actual;
    if (antes === nuevoStock) return;
    t.update(ref, { stock_actual: nuevoStock });
    t.set(db.collection("movimientos_stock").doc(),
      datosMovimiento(productoId, "ajuste", Math.abs(nuevoStock - antes), "Ajuste de " + antes + " a " + nuevoStock));
  });
}

// ----- Imágenes -----
async function subirImagen(archivo) {
  const formulario = new FormData();
  formulario.append("file", archivo);
  formulario.append("upload_preset", CLOUDINARY_PRESET);
  const url = "https://api.cloudinary.com/v1_1/" + CLOUDINARY_NOMBRE + "/image/upload";
  const respuesta = await fetch(url, { method: "POST", body: formulario });
  if (!respuesta.ok) throw new Error("No se pudo subir la imagen");
  return (await respuesta.json()).secure_url;
}

// ----- Pedidos -----
function entradaHistorial(estado, nota) {
  return { estado_nuevo: estado, fecha: new Date().toISOString(), usuario_id: auth.currentUser.uid, nota };
}

async function crearPedido(datos) {
  const ref = await db.collection("pedidos").add({
    ...datos,
    estado: "pendiente",
    repartidor_id: null,
    tiempo_estimado: null,
    fecha_creacion: new Date().toISOString(),
    historial: [entradaHistorial("pendiente", "Pedido creado")]
  });
  return ref.id;
}

// Funciones "escuchar": se vuelven a ejecutar cuando cambian los datos (tiempo real)
function escucharConsulta(consulta, alCambiar) {
  return consulta.onSnapshot(s => alCambiar(ordenarPorFecha(aLista(s))), mostrarError);
}
const escucharTodosLosPedidos = f => escucharConsulta(db.collection("pedidos"), f);
const escucharPedidosCliente = (id, f) => escucharConsulta(db.collection("pedidos").where("cliente_id", "==", id), f);
const escucharEntregas = (id, f) => escucharConsulta(db.collection("pedidos").where("repartidor_id", "==", id), f);
function escucharPedido(id, alCambiar) {
  return db.collection("pedidos").doc(id).onSnapshot(
    d => alCambiar(d.exists ? { id: d.id, ...d.data() } : null), mostrarError);
}

function notificarTiempo(pedidoId, minutos) {
  return db.collection("pedidos").doc(pedidoId).update({ tiempo_estimado: minutos });
}

// Cambia el estado usando el patrón State. El stock se mueve en la MISMA transacción.
async function cambiarEstado(pedidoId, nuevo, nota = "", repartidorId = null) {
  const refPedido = db.collection("pedidos").doc(pedidoId);

  await db.runTransaction(async t => {
    const pedido = (await t.get(refPedido)).data();
    if (!ESTADOS[pedido.estado].puedePasarA(nuevo, pedido.tipo)) {
      throw new Error("No se puede pasar de " + pedido.estado + " a " + nuevo);
    }

    const cambios = {
      estado: nuevo,
      historial: firebase.firestore.FieldValue.arrayUnion(entradaHistorial(nuevo, nota))
    };
    if (nuevo === "en_camino") {
      if (!repartidorId) throw new Error("Primero elige un repartidor");
      cambios.repartidor_id = repartidorId;
    }

    const descontar = nuevo === "confirmado";
    const devolver = nuevo === "cancelado" && pedido.estado === "confirmado";

    if (descontar || devolver) {
      // En una transacción primero van todas las lecturas y después las escrituras
      const refs = pedido.detalles.map(d => db.collection("productos").doc(d.producto_id));
      if (new Set(refs.map(r => r.id)).size !== refs.length) throw new Error("Pedido con productos repetidos");
      const docs = [];
      for (const ref of refs) docs.push(await t.get(ref));

      const lotes = [];
      pedido.detalles.forEach((detalle, i) => {
        if (!docs[i].exists) {
          // El producto se eliminó del catálogo
          if (descontar) throw new Error(detalle.nombre_producto + " ya no existe en el catálogo");
          return; // al cancelar no hay nada que devolver
        }
        const producto = crearObjetoProducto(docs[i].id, docs[i].data());
        const cantidad = detalle.cantidad;
        let tipo;

        if (descontar) {
          if (!cantidadValida(cantidad)) throw new Error("Cantidad no válida (usa múltiplos de 0.5)");
          if (!producto.sePuedeVender()) throw new Error(producto.nombre + " ya no está disponible");
          if (producto.stock_actual < cantidad) throw new Error("Stock insuficiente de " + producto.nombre);
          t.update(refs[i], { stock_actual: producto.stock_actual - cantidad });
          lotes.push(fechaDeLote(producto));
          tipo = "salida";
        } else if (pedido.lotes[i] === fechaDeLote(producto)) {
          t.update(refs[i], { stock_actual: producto.stock_actual + cantidad });
          tipo = "devolucion";
        } else {
          tipo = "baja"; // era de un lote anterior: no se mezcla con el nuevo
        }
        t.set(db.collection("movimientos_stock").doc(),
          datosMovimiento(detalle.producto_id, tipo, cantidad, "Pedido " + pedidoId));
      });
      if (descontar) cambios.lotes = lotes;
    }

    t.update(refPedido, cambios);
  });
}

// Se ejecuta una sola vez desde la consola (F12), con la sesión del administrador
async function cargarDatosIniciales() {
  if ((await listarCategorias()).length > 0) return console.log("Los datos ya existen");
  for (const nombre of ["Pescado entero", "Filetes y cortes", "Mariscos"]) {
    await guardarDocumento("categorias", null, { nombre, descripcion: "", activo: true });
  }
  for (const nombre of ["Centro", "Norte", "Sur"]) {
    await guardarDocumento("zonas_delivery", null, { nombre, tarifa: 1.00, activo: true });
  }
  console.log("Datos cargados");
}