const { Router } = require("express");
const bookReviewController = require("../controllers/bookReview.controller");
const interactionController = require("../controllers/interaction.controller");
const statsController = require("../controllers/stats.controller");
const { authenticateToken } = require("../middlewares/auth");

const router = Router();

// Taller U2 · Tarjeta B: declarar /stats/monthly ANTES de /:id para que no se interprete como ObjectId
router.get("/stats/monthly", statsController.monthlyStats);

router.route("/")
  .get(bookReviewController.list)
  .post(authenticateToken, bookReviewController.create);

router.route("/:id")
  .get(bookReviewController.getById)
  .patch(authenticateToken, bookReviewController.update)
  .delete(authenticateToken, bookReviewController.remove);

// Taller U2 · Tarjeta A: respuestas embebidas y marca «útil»
router.post("/:id/replies", authenticateToken, interactionController.addReply);
router.delete("/:id/replies/:replyId", authenticateToken, interactionController.removeReply);

router.route("/:id/helpful")
  .put(authenticateToken, interactionController.markHelpful)
  .delete(authenticateToken, interactionController.unmarkHelpful);

module.exports = router;