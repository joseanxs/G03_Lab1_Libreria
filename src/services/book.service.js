const prisma = require("../db/prisma");
const HttpError = require("../utils/httpError");
const bookReviewRepository = require("../repositories/bookReview.repository");
const list = () => prisma.book.findMany({ orderBy: { id: "asc" } });

const FIELDS = ["title", "author", "price", "available", "stock"];

const normalize = (data) => {
  const body = { ...data };
  if (body.name !== undefined && body.title === undefined) body.title = body.name;
  if (body.Author !== undefined && body.author === undefined) body.author = body.Author;
  return body;
};

const pick = (data) =>
  Object.fromEntries(FIELDS.filter((k) => data[k] !== undefined).map((k) => [k, data[k]]));

const validate = (data, { partial = false } = {}) => {
  const llega = (campo) => data[campo] !== undefined;

  // Título
  const title = data.title !== undefined ? data.title : data.name;
  if (!partial || llega("title")) {
    if (typeof title !== "string" || title.trim().length < 2) {
      return "El título del libro debe tener al menos 2 caracteres";
    }
  }

  // Precio mayor a 0 y numérico
  if (!partial || llega("price")) {
    if (typeof data.price !== "number" || !Number.isFinite(data.price) || data.price <= 0) {
      return "El precio debe ser un número mayor a 0";
    }
  }

  // Autor
  const author = data.Author !== undefined ? data.Author : data.author;
  if (llega("author")) {
    if (typeof author !== "string" || author.trim().length < 2) {
      return "El autor debe tener al menos 2 caracteres";
    }
  }

  // Stock mayor o igual a 0 si se envía
  if (llega("stock")) {
    if (!Number.isInteger(data.stock) || data.stock < 0) {
      return "El stock debe ser un número entero mayor o igual a 0";
    }
  }

  // Disponibilidad
  if (llega("available")) {
    if (typeof data.available !== "boolean") {
      return "La disponibilidad debe ser true o false";
    }
  }

  // Categoría (opcional): entero o null
  if (llega("categoryId") && data.categoryId !== null && !Number.isInteger(data.categoryId)) {
    return "categoryId debe ser un entero o null";
  }

  return null;
};

const getById = async (id) => {
  const item = await prisma.book.findUnique({ where: { id } });
  if (!item) throw new HttpError(404, "Libro no encontrado");
  return item;
};

const create = async (data) => {
  const body = normalize(data);
  const error = validate(body, { partial: false });
  if (error) throw new HttpError(400, error);
  return prisma.book.create({ data: pick(body) });
};

const update = async (id, data) => {
  const body = normalize(data);
  const error = validate(body, { partial: true });
  if (error) throw new HttpError(400, error);
  await getById(id); // 404 si no existe
  return prisma.book.update({ where: { id }, data: pick(body) });
};

const remove = async (id) => {
  // 1) PostgreSQL primero: es la base que puede rechazar (FK → 409)
  let count;
  try {
    ({ count } = await prisma.book.deleteMany({ where: { id } }));
  } catch (err) {
    if (err.code === "P2003")
      throw new HttpError(409, "No se puede eliminar: el libro tiene pedidos o reseñas asociadas");
    throw err;
  }
  if (count === 0) throw new HttpError(404, "Libro no encontrado");

  // 2) MongoDB después (idempotente: si falla se puede reintentar)
  try {
    await bookReviewRepository.deleteManyByBookId(id);
  } catch (err) {
    console.error(`Reseñas huérfanas del libro ${id}: reintentar deleteManyByBookId`, err);
  }
};

const removeAll = async () => {
  try {
    await prisma.book.deleteMany();
  } catch (err) {
    if (err.code === "P2003")
      throw new HttpError(409, "No se puede eliminar: hay libros con pedidos o reseñas asociadas");
    throw err;
  }
  try {
    await bookReviewRepository.deleteAll();
  } catch (err) {
    console.error("Reseñas huérfanas tras removeAll", err);
  }
};

const createMany = (items) =>
  prisma.$transaction(async (tx) => {
    const created = [];
    for (const [i, item] of items.entries()) {
      const body = normalize(item ?? {});
      const error = validate(body, { partial: false });
      if (error) throw new HttpError(400, `Ítem ${i + 1}: ${error}`);
      created.push(await tx.book.create({ data: pick(body) }));
    }
    return created;
  });

module.exports = { list, getById, create, update, remove, removeAll, createMany }
