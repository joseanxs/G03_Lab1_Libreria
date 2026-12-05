const { Router } = require("express");
const bookReviewController = require("../controllers/bookReview.controller");
const { authenticateToken } = require("../middlewares/auth");

const router = Router();

router.route("/")
  .get(bookReviewController.list)
  .post(authenticateToken, bookReviewController.create);

router.route("/:id")
  .get(bookReviewController.getById)
  .patch(authenticateToken, bookReviewController.update)
  .delete(authenticateToken, bookReviewController.remove);

module.exports = router;