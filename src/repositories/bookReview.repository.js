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

module.exports = {
  create,
  findPage,
  count,
  findById,
  save,
  deleteById,
};
