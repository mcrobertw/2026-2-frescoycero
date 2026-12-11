// Clases del sistema. Lógica del negocio.

// USUARIOS (herencia y polimorfismo)
class Usuario {
  constructor(id, datos) {
    this.id = id;
    this.nombre = datos.nombre;
    this.apellido = datos.apellido;
    this.correo = datos.correo;
    this.rol = datos.rol;
    this.activo = datos.activo;
  }
  nombreCompleto() { return this.nombre + " " + this.apellido; }
  // Cada clase hija responde a su manera
  paginaInicio() { throw new Error("Falta paginaInicio()"); }
  enlacesMenu() { throw new Error("Falta enlacesMenu()"); }
}

class Cliente extends Usuario {
  paginaInicio() { return "/catalogo.html"; }
  enlacesMenu() {
    return [["Catálogo", "/catalogo.html"], ["Carrito", "/carrito.html"], ["Mis pedidos", "/mis-pedidos.html"]];
  }
}

// El administrador puede hacer lo del cliente y además gestionar
class Administrador extends Cliente {
  paginaInicio() { return "/admin/dashboard.html"; }
  // Fuera del panel ve el mismo menú que un cliente
  enlacesMenu(enPanel) {
    if (!enPanel) return super.enlacesMenu();
    return [
      ["Resumen", "/admin/dashboard.html"], ["Pedidos", "/admin/pedidos.html"],
      ["Productos", "/admin/productos.html"], ["Usuarios", "/admin/usuarios.html"],
      ["Categorías", "/admin/categorias.html"], ["Zonas", "/admin/zonas.html"],
      ["Ver tienda", "/catalogo.html"]
    ];
  }
}

class Repartidor extends Usuario {
  paginaInicio() { return "/repartidor/entregas.html"; }
  enlacesMenu() { return [["Mis entregas", "/repartidor/entregas.html"]]; }
}

function crearObjetoUsuario(id, datos) {
  const clases = { cliente: Cliente, administrador: Administrador, repartidor: Repartidor };
  const Clase = clases[datos.rol];
  if (!Clase) throw new Error("Rol desconocido");
  return new Clase(id, datos);
}

// PRODUCTOS (semáforo de frescura)
const DESCUENTOS = { verde: 0, amarillo: 0.15, rojo: 0.30, vencido: 0 };
const MS_POR_DIA = 24 * 60 * 60 * 1000;

// Días desde la captura. Pasado el límite, el pescado ya se vende como congelado
const DIAS_FRESCO = 1;
const DIAS_CONGELADO = 30;
const DIAS_MAXIMO = 60;

// Convierte "2026-11-25" en un número de día, sin problemas de zona horaria
function numeroDeDia(texto) {
  const [a, m, d] = texto.split("-").map(Number);
  return Date.UTC(a, m - 1, d) / MS_POR_DIA;
}

function fechaATexto(fecha) {
  const m = String(fecha.getMonth() + 1).padStart(2, "0");
  const d = String(fecha.getDate()).padStart(2, "0");
  return fecha.getFullYear() + "-" + m + "-" + d;
}

function redondear(valor) { return Math.round((valor + Number.EPSILON) * 100) / 100; }

// Se vende por libras, en múltiplos de media libra
function cantidadValida(cantidad) { return cantidad >= 0.5 && (cantidad * 2) % 1 === 0; }

class Producto {
  constructor(id, datos) {
    Object.assign(this, datos);
    this.id = id;
  }
  calcularEstado(fecha) { throw new Error("Falta calcularEstado()"); }
  etiquetaEstado(fecha) { throw new Error("Falta etiquetaEstado()"); }
  calcularPrecio(fecha = new Date()) {
    return redondear(this.precio * (1 - DESCUENTOS[this.calcularEstado(fecha)]));
  }
  sePuedeVender(fecha = new Date()) {
    return this.activo && this.stock_actual > 0 && this.calcularEstado(fecha) !== "vencido";
  }
}

// Albacora, picudo, gacho...: depende de cuántos días pasaron desde la captura
class PescadoFresco extends Producto {
  calcularEstado(fecha = new Date()) {
    const dias = numeroDeDia(fechaATexto(fecha)) - numeroDeDia(this.fecha_captura);
    if (dias <= DIAS_FRESCO) return "verde";
    if (dias <= DIAS_CONGELADO) return "amarillo";
    if (dias <= DIAS_MAXIMO) return "rojo";
    return "vencido";
  }
  etiquetaEstado(fecha) {
    return { verde: "Fresco (Ultra Instinto)", amarillo: "Congelado (Freezer)", rojo: "Congelado antiguo (Cooler)", vencido: "Vencido (Krilin)" }[this.calcularEstado(fecha)];
  }
}

// Camarón, calamar y otros empacados: depende de cuántos días faltan para caducar
class ProductoEmpacado extends Producto {
  calcularEstado(fecha = new Date()) {
    const faltan = numeroDeDia(this.fecha_caducidad) - numeroDeDia(fechaATexto(fecha));
    if (faltan < 0) return "vencido";
    if (faltan <= 3) return "rojo";
    if (faltan <= 14) return "amarillo";
    return "verde";
  }
  etiquetaEstado(fecha) {
    return { verde: "Vigente", amarillo: "Por vencer", rojo: "Vence pronto", vencido: "Vencido" }[this.calcularEstado(fecha)];
  }
}

function crearObjetoProducto(id, datos) {
  return datos.tipo === "empacado" ? new ProductoEmpacado(id, datos) : new PescadoFresco(id, datos);
}

// PATRÓN STATE
class Estado {
  constructor(nombre, texto, siguientes) {
    this.nombre = nombre;
    this.texto = texto;
    this.siguientes = siguientes; // { retiro: [...], delivery: [...] }
  }
  puedePasarA(nuevo, tipo) { return this.siguientes[tipo].includes(nuevo); }
}

function igualParaAmbos(lista) { return { delivery: lista, retiro: lista }; }

const ESTADOS = {
  pendiente: new Estado("pendiente", "Pendiente", igualParaAmbos(["confirmado", "cancelado"])),
  confirmado: new Estado("confirmado", "Confirmado", igualParaAmbos(["en_preparacion", "cancelado"])),
  en_preparacion: new Estado("en_preparacion", "En preparación", { delivery: ["en_camino"], retiro: ["listo_para_retirar"] }),
  en_camino: new Estado("en_camino", "En camino", { delivery: ["entregado"], retiro: [] }),
  listo_para_retirar: new Estado("listo_para_retirar", "Listo para retirar", { delivery: [], retiro: ["entregado"] }),
  entregado: new Estado("entregado", "Entregado", igualParaAmbos([])),
  cancelado: new Estado("cancelado", "Cancelado", igualParaAmbos([]))
};

// PATRÓN STRATEGY (formas de pago
class FormaPago {
  validar(archivo) { throw new Error("Falta validar()"); }
  async obtenerComprobante(archivo, subir) { throw new Error("Falta obtenerComprobante()"); }
}

class PagoEfectivo extends FormaPago {
  validar() { return null; }
  async obtenerComprobante() { return null; }
}

class PagoTransferencia extends FormaPago {
  validar(archivo) {
    if (!archivo) return "Sube la foto del comprobante";
    if (!archivo.type.startsWith("image/")) return "El comprobante debe ser una imagen";
    if (archivo.size > 5 * 1024 * 1024) return "La imagen debe pesar menos de 5 MB";
    return null;
  }
  async obtenerComprobante(archivo, subir) { return subir(archivo); }
}

const FORMAS_PAGO = { efectivo: new PagoEfectivo(), transferencia: new PagoTransferencia() };