// CONTROLADOR de interacciones (Tarjeta A) · Solo capa HTTP (req, res, next)
const interactionService = require("../services/interaction.service");

const addReply = async (req, res, next) => {
  try {
    const reply = await interactionService.addReply(req.params.id, req.body, req.user);
    res.status(201).json(reply);
  } catch (err) {
    next(err);
  }
};

const removeReply = async (req, res, next) => {
  try {
    await interactionService.removeReply(req.params.id, req.params.replyId, req.user);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

const markHelpful = async (req, res, next) => {
  try {
    const result = await interactionService.markHelpful(req.params.id, req.user);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

const unmarkHelpful = async (req, res, next) => {
  try {
    const result = await interactionService.unmarkHelpful(req.params.id, req.user);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  addReply,
  removeReply,
  markHelpful,
  unmarkHelpful,
};
