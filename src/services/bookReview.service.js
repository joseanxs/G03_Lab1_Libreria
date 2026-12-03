const BookReview = require("../models/bookReview");
const HttpError = require("../utils/httpError");

// Campos que el cliente puede enviar al crear (helpfulVotes y replies se llenan por otras operaciones)
const CAMPOS_PERMITIDOS = ["bookId", "bookTitle", "user", "rating", "readingFormat", "title", "comment", "tags"];
const CAMPOS_EDITABLES = new Set(["rating", "readingFormat", "title", "comment", "tags"]);
const CAMPOS_ORDENABLES = new Set(["createdAt", "rating", "helpfulVotes"]);
const LIMITE_MAXIMO = 50;

const pick = (origen = {}) =>
  Object.fromEntries(CAMPOS_PERMITIDOS.filter((c) => origen[c] !== undefined).map((c) => [c, origen[c]]));

const create = async (body) => BookReview.create(pick(body));

const enteroPositivo = (valor, campo, maximo = Number.MAX_SAFE_INTEGER) => {
  const numero = typeof valor === "string" && /^\d+$/.test(valor) ? Number(valor) : NaN;
  if (!Number.isSafeInteger(numero) || numero < 1 || numero > maximo) {
    const rango = maximo === Number.MAX_SAFE_INTEGER ? "positivo" : `entre 1 y ${maximo}`;
    throw new HttpError(400, `${campo} debe ser un entero ${rango}`);
  }
  return numero;
};

const list = async (query) => {
  const { bookId, minRating, maxRating, sort = "-createdAt" } = query;
  const page = enteroPositivo(query.page ?? "1", "page");
  const limit = enteroPositivo(query.limit ?? "10", "limit", LIMITE_MAXIMO);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) throw new HttpError(400, "La página solicitada es demasiado grande");

  if (typeof sort !== "string") throw new HttpError(400, "Campo de orden no permitido");
  const direction = sort.startsWith("-") ? -1 : 1;
  const sortField = direction === -1 ? sort.slice(1) : sort;
  if (!CAMPOS_ORDENABLES.has(sortField)) throw new HttpError(400, "Campo de orden no permitido");

  const filter = {};
  if (bookId !== undefined) filter.bookId = enteroPositivo(bookId, "bookId");
  if (minRating !== undefined || maxRating !== undefined) {
    filter.rating = {};
    if (minRating !== undefined) filter.rating.$gte = enteroPositivo(minRating, "minRating", 5);
    if (maxRating !== undefined) filter.rating.$lte = enteroPositivo(maxRating, "maxRating", 5);
    if (filter.rating.$gte > filter.rating.$lte) {
      throw new HttpError(400, "minRating debe ser menor o igual a maxRating");
    }
  }

  const [data, total] = await Promise.all([
    BookReview.find(filter).sort({ [sortField]: direction, _id: direction }).skip(skip).limit(limit),
    BookReview.countDocuments(filter),
  ]);
  return { data, total, page, limit, pages: Math.ceil(total / limit) };
};

const validarId = (id) => {
  if (!/^[a-f\d]{24}$/i.test(id)) throw new HttpError(400, "Id de reseña inválido");
};

const getById = async (id) => {
  validarId(id);
  const review = await BookReview.findById(id);
  if (!review) throw new HttpError(404, "Reseña no encontrada");
  return review;
};

const update = async (id, body) => {
  const review = await getById(id);
  const campos = body && typeof body === "object" && !Array.isArray(body) ? Object.keys(body) : [];
  if (campos.length === 0) throw new HttpError(400, "Envía al menos un campo editable");
  const campoProhibido = campos.find((campo) => !CAMPOS_EDITABLES.has(campo));
  if (campoProhibido !== undefined) throw new HttpError(400, `Campo no editable: ${campoProhibido}`);
  review.set(body);
  try {
    return await review.save();
  } catch (error) {
    if (error.name === "DocumentNotFoundError") throw new HttpError(404, "Reseña no encontrada");
    throw error;
  }
};

const remove = async (id) => {
  validarId(id);
  const review = await BookReview.findByIdAndDelete(id);
  if (!review) throw new HttpError(404, "Reseña no encontrada");
};

module.exports = { create, list, getById, update, remove };
