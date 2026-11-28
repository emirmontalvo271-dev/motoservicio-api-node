import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { pool } from "./db.js";

dotenv.config();

const app = express();
const port = process.env.PORT || 3001;

const allowedOrigins = ["http://localhost:5173", "https://mi-sitio.com"];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Origen no permitido por CORS"));
      }
    },
  }),
);

app.use(express.json());

// GET .- consultar y devolver datos
// POST .- crear un nuevo registro
// PATCH .- actualizar parcialmente un registro existente
// PUT .- actualizar un recurso completo
// DELETE .- eliminar un registro existente

app.get("/", async (req, res) => {
  res.json({
    message:
      "Bienvenido al backend de mi motoservicio para conectarse al frontend de la app",
  });
});

app.get("/api/categorias", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, nombre FROM categorias ORDER BY id",
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Error al consultar categorias",
    });
  }
});

app.get("/api/clientes", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, nombre, apellido_paterno, apellido_materno,
        telefono, direccion, correo 
        FROM clientes ORDER BY id`,
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Error al consultar clientes",
    });
  }
});

app.get("/api/pedidos", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT 
          pedidos.id, 
          pedidos.cliente_id,
          categorias.nombre AS categoria, 
          CONCAT_WS(' ', clientes.nombre, clientes.apellido_paterno, clientes.apellido_materno) AS cliente, 
          pedidos.estado_id,
          estados.nombre AS estado,
          estados.color AS estado_color,
          pedidos.repartidor_id,
          CONCAT_WS(' ', repartidores.nombre, repartidores.apellido_paterno, repartidores.apellido_materno) AS repartidos, 
          pedidos.precio, 
          pedidos.descripcion, 
          pedidos.destino_lat, 
          pedidos.destino_lng, 
          pedidos.creado_en, 
          pedidos.duracion_min, 
          pedidos.distancia_km, 
          pedidos.direccion_origen, 
          pedidos.direccion_destino, 
          pedidos.origen_lat, 
          pedidos.origen_lng
            FROM pedidos
            JOIN clientes ON clientes.id = pedidos.cliente_id
            JOIN categorias ON categorias.id = pedidos.categoria_id
            JOIN estados ON estados.id = pedidos.estado_id
            JOIN repartidores ON repartidores.id = pedidos.repartidor_id 
            ORDER BY pedidos.id DESC`,
    );

    setTimeout(() => {
      res.json(result.rows);
    }, 1000);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Error al consultar pedidos",
    });
  }
});

app.post("/api/pedidos", async (req, res) => {
  const {
    cliente_id,
    categoria_id,
    repartidor_id,
    estado_id,
    descripcion,
    direccion_origen,
    origen_lat,
    origen_lng,
    direccion_destino,
    destino_lat,
    destino_lng,
    duracion_min,
    distancia_km,
    precio,
  } = req.body;

  if (
    !cliente_id ||
    !categoria_id ||
    !repartidor_id ||
    !direccion_destino ||
    precio === undefined ||
    precio === null
  ) {
    return res.status(400).json({
      error:
        "Los campos cliente, categoria, repartidor, direccion de destino y precio son obligatorios",
    });
  }

  try {
    let pedidoEstadoId = estado_id;
    if (!pedidoEstadoId) {
      const estado = await pool.query(
        "SELECT id FROM estados WHERE nombre = 'Pendiente' LIMIT 1",
      );
      pedidoEstadoId = estado.rows[0]?.id;
    }

    if (!pedidoEstadoId) {
      return res
        .status(400)
        .json({ error: "No se pudo determinar el estado del pedido" });
    }

    const result = await pool.query(
      `INSERT INTO pedidos 
        (cliente_id, categoria_id, repartidor_id, estado_id, descripcion, direccion_origen, origen_lat, origen_lng, direccion_destino, destino_lat, destino_lng, duracion_min, distancia_km, precio)
      VALUES 
        ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING *`,
      [
        cliente_id,
        categoria_id,
        repartidor_id,
        pedidoEstadoId,
        descripcion,
        direccion_origen,
        origen_lat,
        origen_lng,
        direccion_destino,
        destino_lat,
        destino_lng,
        duracion_min,
        distancia_km,
        precio,
      ],
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Error al crear el pedido",
    });
  }
});

app.patch("/api/pedidos/:id/cancelar", async (req, res) => {
  const { id } = req.params;
  const { fecha, nombre, estatus, estado_id } = req.body || {};

  try {
    const existing = await pool.query("SELECT * FROM pedidos WHERE id = $1", [
      id,
    ]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: "Pedido no encontrado" });
    }

    let nuevoEstadoId = estado_id ?? existing.rows[0].estado_id;

    if (estatus) {
      const estadoRow = await pool.query(
        "SELECT id FROM estados WHERE LOWER(nombre) = LOWER($1) LIMIT 1",
        [estatus],
      );
      if (estadoRow.rows.length > 0) {
        nuevoEstadoId = estadoRow.rows[0].id;
      }
    } else if (!estado_id) {
      const canceladoRow = await pool.query(
        "SELECT id FROM estados WHERE LOWER(nombre) = 'cancelado' LIMIT 1",
      );
      if (canceladoRow.rows.length > 0) {
        nuevoEstadoId = canceladoRow.rows[0].id;
      }
    }

    const nuevaDescripcion =
      nombre !== undefined ? nombre : existing.rows[0].descripcion;
    const nuevaFecha =
      fecha !== undefined ? fecha : existing.rows[0].creado_en;

    const result = await pool.query(
      `UPDATE pedidos
       SET estado_id = $1,
           descripcion = $2,
           creado_en = $3
       WHERE id = $4
       RETURNING *`,
      [nuevoEstadoId, nuevaDescripcion, nuevaFecha, id],
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al cancelar el pedido" });
  }
});

app.put("/api/pedidos/:id", async (req, res) => {
  const { id } = req.params;
  const {
    cliente_id,
    categoria_id,
    repartidor_id,
    estado_id,
    descripcion,
    direccion_origen,
    origen_lat,
    origen_lng,
    direccion_destino,
    destino_lat,
    destino_lng,
    duracion_min,
    distancia_km,
    precio,
  } = req.body;

  if (
    !cliente_id ||
    !categoria_id ||
    !repartidor_id ||
    !estado_id ||
    !direccion_destino ||
    precio === undefined ||
    precio === null
  ) {
    return res.status(400).json({
      error:
        "Todos los campos principales del pedido (cliente_id, categoria_id, repartidor_id, estado_id, direccion_destino y precio) son obligatorios",
    });
  }

  try {
    const result = await pool.query(
      `UPDATE pedidos
       SET cliente_id = $1,
           categoria_id = $2,
           repartidor_id = $3,
           estado_id = $4,
           descripcion = $5,
           direccion_origen = $6,
           origen_lat = $7,
           origen_lng = $8,
           direccion_destino = $9,
           destino_lat = $10,
           destino_lng = $11,
           duracion_min = $12,
           distancia_km = $13,
           precio = $14
       WHERE id = $15
       RETURNING *`,
      [
        cliente_id,
        categoria_id,
        repartidor_id,
        estado_id,
        descripcion ?? null,
        direccion_origen ?? null,
        origen_lat ?? null,
        origen_lng ?? null,
        direccion_destino,
        destino_lat ?? null,
        destino_lng ?? null,
        duracion_min ?? null,
        distancia_km ?? null,
        precio,
        id,
      ],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Pedido no encontrado" });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al modificar el pedido" });
  }
});

app.put("/api/clientes/:id", async (req, res) => {
  const { id } = req.params;
  const {
    nombre,
    apellido_paterno,
    apellido_materno,
    telefono,
    direccion,
    correo,
  } = req.body;

  if (!nombre || !apellido_paterno || !telefono || !direccion || !correo) {
    return res.status(400).json({
      error:
        "Los campos nombre, apellido_paterno, telefono, direccion y correo son obligatorios",
    });
  }

  try {
    const result = await pool.query(
      `UPDATE clientes
       SET nombre = $1,
           apellido_paterno = $2,
           apellido_materno = $3,
           telefono = $4,
           direccion = $5,
           correo = $6
       WHERE id = $7
       RETURNING *`,
      [
        nombre,
        apellido_paterno,
        apellido_materno ?? "",
        telefono,
        direccion,
        correo,
        id,
      ],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Cliente no encontrado" });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al modificar el cliente" });
  }
});

app.put("/api/categorias/:id", async (req, res) => {
  const { id } = req.params;
  const { nombre } = req.body;

  if (!nombre) {
    return res.status(400).json({ error: "El campo nombre es obligatorio" });
  }

  try {
    const result = await pool.query(
      `UPDATE categorias
       SET nombre = $1
       WHERE id = $2
       RETURNING *`,
      [nombre, id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Categoría no encontrada" });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error al modificar la categoría" });
  }
});

app.listen(port, () => {
  console.log(`Backend disponible en http://localhost:${port}`);
});