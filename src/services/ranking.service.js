// SERVICIO del ranking (Tarjeta C) · une MongoDB y PostgreSQL sin N+1
const rankingRepository = require("../repositories/ranking.repository");
const bookRepository = require("../repositories/book.repository");
const HttpError = require("../utils/httpError");

const MAX_LIMIT = 50;

const positiveInt = (value, name, defaultValue) => {
  if (value === undefined) return defaultValue;
  const number = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(number) || number < 1)
    throw new HttpError(400, `${name} debe ser un entero positivo`);
  return number;
};

const ranking = async (query) => {
  const minReviews = positiveInt(query.minReviews, "minReviews", 1);
  const limit = Math.min(positiveInt(query.limit, "limit", 5), MAX_LIMIT);
  const category = typeof query.category === "string" ? query.category.trim() : "";

  const stats = await rankingRepository.averageByBook(minReviews); // consulta 1: MongoDB
  const books = await bookRepository.findManyByIds(stats.map((s) => s._id), category); // consulta 2: PostgreSQL
  const byId = new Map(books.map((b) => [b.id, b]));

  const data = [];
  // Se recorre en el orden de MongoDB: findMany no respeta el orden de los ids
  for (const { _id, average, total } of stats) {
    const book = byId.get(_id);
    if (!book) {
      // Con category no se distingue un libro borrado de uno de otra categoría
      if (!category) console.warn(`Reseñas huérfanas: el libro ${_id} no existe en PostgreSQL (${total})`);
      continue;
    }
    // El límite se aplica DESPUÉS de filtrar
    if (data.length < limit) {
      data.push({ position: data.length + 1, book, average: Math.round(average * 10) / 10, total });
    }
  }

  return { minReviews, category: category || null, data };
};

const myReviews = async (userId, query) => {
  const page = positiveInt(query.page, "page", 1);
  const limit = Math.min(positiveInt(query.limit, "limit", 10), MAX_LIMIT);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) throw new HttpError(400, "La página solicitada es demasiado grande");

  const [reviews, total] = await Promise.all([
    rankingRepository.findByUser({ userId, skip, limit }),
    rankingRepository.countByUser(userId),
  ]);

  const books = await bookRepository.findManyByIds([...new Set(reviews.map((r) => r.bookId))]);
  const byId = new Map(books.map((b) => [b.id, b]));
  const data = reviews.map((r) => ({ ...r, book: byId.get(r.bookId) ?? null }));

  return { data, total, page, limit, pages: Math.ceil(total / limit) };
};

module.exports = { ranking, myReviews };
