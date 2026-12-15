// CONTROLADOR de estadísticas (Tarjeta B) · Solo capa HTTP (req, res, next)
const statsService = require("../services/stats.service");

const summaryByBook = async (req, res, next) => {
  try {
    const result = await statsService.summaryByBook(req.params.id, req.query);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

const monthlyStats = async (req, res, next) => {
  try {
    const result = await statsService.monthlyStats(req.query);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  summaryByBook,
  monthlyStats,
};
