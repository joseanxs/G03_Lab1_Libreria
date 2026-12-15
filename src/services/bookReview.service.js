const prisma = require("../db/prisma");
const bookReviewRepository = require("../repositories/bookReview.repository");
const HttpError = require("../utils/httpError");

// Campos que el cliente puede enviar al crear. bookTitle y user NO: salen de PostgreSQL y del token.
// (helpfulVotes y replies se llenan por otras operaciones)
const CAMPOS_PERMITIDOS = ["bookId", "rating", "readingFormat", "title", "comment", "tags"];
const CAMPOS_EDITABLES = new Set(["rating", "readingFormat", "title", "comment", "tags"]);
const CAMPOS_ORDENABLES = {
  createdAt: "createdAt",
  rating: "rating",
  helpfulVotes: "helpfulVotes",
  helpful: "helpfulVotes",
};
const LIMITE_MAXIMO = 50;

// Datos del libro que se muestran junto a las reseñas
const BOOK_PUBLIC = { id: true, title: true, author: true, price: true, available: true };

const pick = (origen = {}) =>
  Object.fromEntries(CAMPOS_PERMITIDOS.filter((c) => origen[c] !== undefined).map((c) => [c, origen[c]]));

const enteroPositivo = (valor, campo, maximo = Number.MAX_SAFE_INTEGER) => {
  const numero = typeof valor === "string" && /^\d+$/.test(valor) ? Number(valor) : NaN;
  if (!Number.isSafeInteger(numero) || numero < 1 || numero > maximo) {
    const rango = maximo === Number.MAX_SAFE_INTEGER ? "positivo" : `entre 1 y ${maximo}`;
    throw new HttpError(400, `${campo} debe ser un entero ${rango}`);
  }
  return numero;
};

const validarId = (id) => {
  if (!/^[a-f\d]{24}$/i.test(id)) throw new HttpError(400, "Id de reseña inválido");
};

const verificarAutorizacion = (review, actor) => {
  if (!actor) throw new HttpError(401, "Autenticación requerida");
  if (review.user?.userId !== actor.id && actor.role !== "ADMIN") {
    throw new HttpError(403, "No tienes permisos para modificar o eliminar esta reseña");
  }
};

const buildQuery = (query) => {
  const { bookId, minRating, maxRating, sort = "-createdAt" } = query;
  const page = enteroPositivo(query.page ?? "1", "page");
  const limit = enteroPositivo(query.limit ?? "10", "limit", LIMITE_MAXIMO);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) throw new HttpError(400, "La página solicitada es demasiado grande");

  if (typeof sort !== "string") throw new HttpError(400, "Campo de orden no permitido");
  const direction = sort.startsWith("-") ? -1 : 1;
  const rawSortField = direction === -1 ? sort.slice(1) : sort;
  if (!Object.hasOwn(CAMPOS_ORDENABLES, rawSortField)) {
    throw new HttpError(400, "Campo de orden no permitido");
  }
  const sortField = CAMPOS_ORDENABLES[rawSortField];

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

  return {
    filter,
    sort: { [sortField]: direction, _id: direction },
    page,
    limit,
    skip,
  };
};

// POST: LEER y validar en PostgreSQL primero, ESCRIBIR en MongoDB al final
const create = async (body, actor) => {
  if (!actor) throw new HttpError(401, "Autenticación requerida");
  const bookId = body?.bookId;
  if (!Number.isSafeInteger(bookId) || bookId < 1)
    throw new HttpError(400, "bookId debe ser un entero positivo");

  const [book, author] = await Promise.all([
    prisma.book.findUnique({ where: { id: bookId }, select: { id: true, title: true } }),
    prisma.user.findUnique({ where: { id: actor.id }, select: { id: true, name: true } }),
  ]);
  if (!book) throw new HttpError(404, "Libro no encontrado");
  if (!author) throw new HttpError(401, "El usuario del token ya no existe");

  // usuario y título salen de PostgreSQL/token, nunca del body
  return bookReviewRepository.create({
    ...pick(body),
    bookId: book.id,
    bookTitle: book.title,
    user: { userId: author.id, name: author.name },
  });
};

const list = async (query) => {
  const { filter, sort, page, limit, skip } = buildQuery(query);
  const [reviews, total] = await Promise.all([
    bookReviewRepository.findPage({ filter, sort, skip, limit }),
    bookReviewRepository.count(filter),
  ]);

  // Datos del libro desde PostgreSQL con UNA consulta IN (sin N+1)
  const ids = [...new Set(reviews.map((r) => r.bookId))];
  const books = ids.length
    ? await prisma.book.findMany({ where: { id: { in: ids } }, select: BOOK_PUBLIC })
    : [];
  const byId = new Map(books.map((b) => [b.id, b]));

  const data = reviews.map((r) => ({
    ...(typeof r.toJSON === "function" ? r.toJSON() : r),
    book: byId.get(r.bookId) ?? null,
  }));
  return { data, total, page, limit, pages: Math.ceil(total / limit) };
};

// GET /api/books/:id/book-reviews → libro (PostgreSQL) + resumen (aggregate) + reseñas (MongoDB)
const listByBook = async (rawId, query) => {
  const bookId = enteroPositivo(String(rawId), "id");
  const book = await prisma.book.findUnique({ where: { id: bookId }, select: BOOK_PUBLIC });
  if (!book) throw new HttpError(404, "Libro no encontrado");

  const { filter, sort, page, limit, skip } = buildQuery({ ...query, bookId: String(bookId) });
  const [stats, data, total] = await Promise.all([
    bookReviewRepository.statsByBook(bookId),
    bookReviewRepository.findPage({ filter, sort, skip, limit }),
    bookReviewRepository.count(filter),
  ]);

  const s = stats.summary[0];
  const byRating = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  stats.byRating.forEach((g) => {
    byRating[g._id] = g.count;
  });

  return {
    book,
    summary: {
      total: s?.total ?? 0,
      average: s ? Math.round(s.average * 100) / 100 : null,
      byRating,
    },
    reviews: { data, total, page, limit, pages: Math.ceil(total / limit) },
  };
};

const getById = async (id) => {
  validarId(id);
  const review = await bookReviewRepository.findById(id);
  if (!review) throw new HttpError(404, "Reseña no encontrada");
  return review;
};

const update = async (id, body, actor) => {
  const review = await getById(id);
  verificarAutorizacion(review, actor);
  const campos = body && typeof body === "object" && !Array.isArray(body) ? Object.keys(body) : [];
  if (campos.length === 0) throw new HttpError(400, "Envía al menos un campo editable");
  const campoProhibido = campos.find((campo) => !CAMPOS_EDITABLES.has(campo));
  if (campoProhibido !== undefined) throw new HttpError(400, `Campo no editable: ${campoProhibido}`);
  return bookReviewRepository.save(review, body);
};

const remove = async (id, actor) => {
  const review = await getById(id);
  verificarAutorizacion(review, actor);
  const deleted = await bookReviewRepository.deleteById(id);
  if (!deleted) throw new HttpError(404, "Reseña no encontrada");
};

module.exports = { create, list, listByBook, getById, update, remove };