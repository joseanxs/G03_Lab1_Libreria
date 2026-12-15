// REPOSITORIO de interacciones (Tarjeta A) · MongoDB con Mongoose
// Todas las modificaciones usan una sola escritura atómica ($push, $pull, $addToSet, $inc)
const mongoose = require("mongoose");
const BookReview = require("../models/bookReview");

const isValidId = (id) => mongoose.isObjectIdOrHexString(id);

const findById = (id) => BookReview.findById(id);

// POST /:id/replies → agrega subdocumento con $push y runValidators en una sola escritura
const addReply = async (reviewId, { userId, author, text }) => {
  const replyId = new mongoose.Types.ObjectId();
  const updated = await BookReview.findByIdAndUpdate(
    reviewId,
    {
      $push: {
        replies: { _id: replyId, userId, author, text },
      },
    },
    { returnDocument: "after", runValidators: true }
  );
  if (!updated) return null;
  return updated.replies.id(replyId);
};

// DELETE /:id/replies/:replyId → quita el subdocumento con $pull si coincide el autor
const removeReplyByOwner = (reviewId, replyId, userId) =>
  BookReview.findOneAndUpdate(
    {
      _id: reviewId,
      replies: { $elemMatch: { _id: replyId, userId } },
    },
    { $pull: { replies: { _id: replyId } } },
    { returnDocument: "after" }
  );

// DELETE /:id/replies/:replyId → quita el subdocumento con $pull cuando el actor es ADMIN
const removeReplyAsAdmin = (reviewId, replyId) =>
  BookReview.findOneAndUpdate(
    {
      _id: reviewId,
      "replies._id": replyId,
    },
    { $pull: { replies: { _id: replyId } } },
    { returnDocument: "after" }
  );

// PUT /:id/helpful → marca como útil con $addToSet + $inc en una sola escritura atómica
const addHelpful = (reviewId, userId) =>
  BookReview.findOneAndUpdate(
    {
      _id: reviewId,
      "user.userId": { $ne: userId },
      helpfulBy: { $ne: userId },
    },
    {
      $addToSet: { helpfulBy: userId },
      $inc: { helpfulVotes: 1 },
    },
    { returnDocument: "after" }
  );

// DELETE /:id/helpful → quita la marca con $pull + $inc en una sola escritura atómica
const removeHelpful = (reviewId, userId) =>
  BookReview.findOneAndUpdate(
    {
      _id: reviewId,
      helpfulBy: userId,
    },
    {
      $pull: { helpfulBy: userId },
      $inc: { helpfulVotes: -1 },
    },
    { returnDocument: "after" }
  );

module.exports = {
  isValidId,
  findById,
  addReply,
  removeReplyByOwner,
  removeReplyAsAdmin,
  addHelpful,
  removeHelpful,
};
