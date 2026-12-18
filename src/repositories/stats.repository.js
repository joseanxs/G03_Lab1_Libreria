// REPOSITORIO de estadísticas (Tarjeta B) · MongoDB con pipeline de agregación
// Único archivo de Tarjeta B que accede al modelo Mongoose BookReview
const BookReview = require("../models/bookReview");

// Resumen completo de un libro en UN solo viaje a MongoDB ($match + $facet)
// aggregate NO convierte tipos: bookId entra como Number y from/to como Date
const summaryByBook = async ({ bookId, from, to }) => {
  const match = { bookId };
  if (from || to) {
    match.createdAt = {};
    if (from) match.createdAt.$gte = from;
    if (to) match.createdAt.$lte = to;
  }

  const [result] = await BookReview.aggregate([
    { $match: match },
    {
      $facet: {
        general: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              average: { $avg: "$rating" },
              lastReviewAt: { $max: "$createdAt" },
            },
          },
        ],
        distribution: [
          { $group: { _id: "$rating", count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ],
        byReadingFormat: [
          { $group: { _id: "$readingFormat", count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ],
        topTags: [
          { $unwind: "$tags" },
          { $group: { _id: "$tags", count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
          { $limit: 3 },
        ],
      },
    },
  ]);

  return result ?? { general: [], distribution: [], byReadingFormat: [], topTags: [] };
};

// Evolución de reseñas por mes ($month) o semana ISO ($isoWeek) en un año dado
const periodStats = ({ year, bookId, groupBy = "month" }) => {
  const start = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0));

  const match = { createdAt: { $gte: start, $lt: end } };
  if (bookId !== undefined) match.bookId = bookId;

  const periodExpr = groupBy === "week" ? { $isoWeek: "$createdAt" } : { $month: "$createdAt" };

  return BookReview.aggregate([
    { $match: match },
    {
      $group: {
        _id: periodExpr,
        total: { $sum: 1 },
        average: { $avg: "$rating" },
      },
    },
    { $sort: { _id: 1 } },
  ]);
};

module.exports = {
  summaryByBook,
  periodStats,
};
