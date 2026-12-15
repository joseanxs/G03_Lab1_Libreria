// SERVICIO de interacciones (Tarjeta A) · Reglas de negocio entre PostgreSQL y MongoDB
const interactionRepository = require("../repositories/interaction.repository");
const userRepository = require("../repositories/user.repository");
const HttpError = require("../utils/httpError");

const validarObjectId = (id, etiqueta = "reseña") => {
  if (!interactionRepository.isValidId(id)) {
    throw new HttpError(400, `Id de ${etiqueta} inválido`);
  }
};

// POST /api/book-reviews/:id/replies
// Lee el nombre del autor desde PostgreSQL (user.repository), nunca del body, y escribe con $push
const addReply = async (reviewId, body, actor) => {
  if (!actor) throw new HttpError(401, "Autenticación requerida");
  validarObjectId(reviewId, "reseña");

  if (body?.text !== undefined && typeof body.text !== "string") {
    throw new HttpError(400, "El texto de la respuesta debe ser una cadena de texto");
  }

  const authorUser = await userRepository.findById(actor.id);
  if (!authorUser) throw new HttpError(401, "El usuario del token ya no existe");

  const reply = await interactionRepository.addReply(reviewId, {
    userId: authorUser.id,
    author: authorUser.name,
    text: body?.text,
  });

  if (!reply) throw new HttpError(404, "Reseña no encontrada");
  return reply;
};

// DELETE /api/book-reviews/:id/replies/:replyId
// Solo quien respondió o un ADMIN puede eliminar la respuesta con $pull
const removeReply = async (reviewId, replyId, actor) => {
  if (!actor) throw new HttpError(401, "Autenticación requerida");
  validarObjectId(reviewId, "reseña");
  validarObjectId(replyId, "respuesta");

  const updated =
    actor.role === "ADMIN"
      ? await interactionRepository.removeReplyAsAdmin(reviewId, replyId)
      : await interactionRepository.removeReplyByOwner(reviewId, replyId, actor.id);

  if (updated) return;

  const review = await interactionRepository.findById(reviewId);
  if (!review) throw new HttpError(404, "Reseña no encontrada");

  const reply = review.replies.id(replyId);
  if (!reply) throw new HttpError(404, "Respuesta no encontrada");

  throw new HttpError(403, "No tienes permisos para eliminar esta respuesta");
};

// PUT /api/book-reviews/:id/helpful
// Marca como útil con $addToSet (idempotente). Rechaza con 403 si es su propia reseña
const markHelpful = async (reviewId, actor) => {
  if (!actor) throw new HttpError(401, "Autenticación requerida");
  validarObjectId(reviewId, "reseña");

  const updated = await interactionRepository.addHelpful(reviewId, actor.id);
  if (updated) {
    return {
      reviewId: String(updated._id),
      helpfulCount: updated.helpfulCount,
      markedByMe: updated.helpfulBy.includes(actor.id),
    };
  }

  const review = await interactionRepository.findById(reviewId);
  if (!review) throw new HttpError(404, "Reseña no encontrada");

  if (review.user?.userId === actor.id) {
    throw new HttpError(403, "No puedes marcar tu propia reseña como útil");
  }

  return {
    reviewId: String(review._id),
    helpfulCount: review.helpfulCount,
    markedByMe: review.helpfulBy.includes(actor.id),
  };
};

// DELETE /api/book-reviews/:id/helpful
// Quita la marca de útil con $pull (idempotente)
const unmarkHelpful = async (reviewId, actor) => {
  if (!actor) throw new HttpError(401, "Autenticación requerida");
  validarObjectId(reviewId, "reseña");

  const updated = await interactionRepository.removeHelpful(reviewId, actor.id);
  if (updated) {
    return {
      reviewId: String(updated._id),
      helpfulCount: updated.helpfulCount,
      markedByMe: updated.helpfulBy.includes(actor.id),
    };
  }

  const review = await interactionRepository.findById(reviewId);
  if (!review) throw new HttpError(404, "Reseña no encontrada");

  return {
    reviewId: String(review._id),
    helpfulCount: review.helpfulCount,
    markedByMe: false,
  };
};

module.exports = {
  addReply,
  removeReply,
  markHelpful,
  unmarkHelpful,
};
