// REPOSITORIO del ranking (Tarjeta C) · MongoDB con pipeline de agregación
const BookReview = require("../models/bookReview");

// Promedio y total por libro en UNA consulta
const averageByBook = (minReviews) =>
  BookReview.aggregate([
    { $group: { _id: "$bookId", average: { $avg: "$rating" }, total: { $sum: 1 } } },
    { $match: { total: { $gte: minReviews } } },
    { $sort: { average: -1, total: -1, _id: 1 } }, // _id desempata
  ]);

// Reseñas de un usuario, sin respuestas ni datos de «útil»
const findByUser = ({ userId, skip, limit }) =>
  BookReview.find({ "user.userId": userId })
    .select("-replies -helpfulBy -helpfulVotes")
    .sort({ createdAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

const countByUser = (userId) => BookReview.countDocuments({ "user.userId": userId });

module.exports = { averageByBook, findByUser, countByUser };
