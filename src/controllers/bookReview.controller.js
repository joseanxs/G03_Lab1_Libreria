const bookReviewService = require("../services/bookReview.service");

const create = async (req, res, next) => {
  try {
    const review = await bookReviewService.create(req.body, req.user);
    res.status(201).json(review);
  } catch (err) {
    next(err);
  }
};

const list = async (req, res, next) => {
  try {
    res.json(await bookReviewService.list(req.query));
  } catch (err) {
    next(err);
  }
};

const listByBook = async (req, res, next) => {
  try {
    res.json(await bookReviewService.listByBook(req.params.id, req.query));
  } catch (err) {
    next(err);
  }
};

const getById = async (req, res, next) => {
  try {
    res.json(await bookReviewService.getById(req.params.id));
  } catch (err) {
    next(err);
  }
};

const update = async (req, res, next) => {
  try {
    res.json(await bookReviewService.update(req.params.id, req.body, req.user));
  } catch (err) {
    next(err);
  }
};

const remove = async (req, res, next) => {
  try {
    await bookReviewService.remove(req.params.id, req.user);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

module.exports = { create, list, listByBook, getById, update, remove };