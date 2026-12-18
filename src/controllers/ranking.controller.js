// CONTROLADOR del ranking (Tarjeta C) · Solo capa HTTP
const rankingService = require("../services/ranking.service");

const ranking = async (req, res, next) => {
  try {
    res.json(await rankingService.ranking(req.query));
  } catch (err) {
    next(err);
  }
};

const myReviews = async (req, res, next) => {
  try {
    // El id del usuario sale del token, nunca de la URL ni del body
    res.json(await rankingService.myReviews(req.user.id, req.query));
  } catch (err) {
    next(err);
  }
};

module.exports = { ranking, myReviews };
