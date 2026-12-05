const BookReview = require("../models/bookReview");

// Único archivo de la API que accede directamente al modelo Mongoose de reseñas
const create = (data) => BookReview.create(data);

const findPage = ({ filter, sort, skip, limit }) =>
  BookReview.find(filter).sort(sort).skip(skip).limit(limit);

const count = (filter) => BookReview.countDocuments(filter);

const findById = (id) => BookReview.findById(id);

const save = (review, changes) => {
  if (changes) review.set(changes);
  return review.save();
};

const deleteById = (id) => BookReview.findByIdAndDelete(id);

// Resumen de un libro en UNA consulta: total, promedio y conteo por calificación
const statsByBook = async (bookId) => {
  const [result] = await BookReview.aggregate([
    { $match: { bookId } },
    {
      $facet: {
        summary: [{ $group: { _id: null, total: { $sum: 1 }, average: { $avg: "$rating" } } }],
        byRating: [{ $group: { _id: "$rating", count: { $sum: 1 } } }, { $sort: { _id: 1 } }],
      },
    },
  ]);
  return result;
};

const deleteManyByBookId = async (bookId) => (await BookReview.deleteMany({ bookId })).deletedCount;

const deleteAll = async () => (await BookReview.deleteMany({})).deletedCount;

module.exports = {
  create,
  findPage,
  count,
  findById,
  save,
  deleteById,
  statsByBook,
  deleteManyByBookId,
  deleteAll,
};