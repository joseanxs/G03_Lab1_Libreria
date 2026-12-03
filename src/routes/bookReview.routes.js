const { Router } = require("express");
const bookReviewController = require("../controllers/bookReview.controller");

const router = Router();

router.route("/")
  .get(bookReviewController.list)
  .post(bookReviewController.create);

router.route("/:id")
  .get(bookReviewController.getById)
  .patch(bookReviewController.update)
  .delete(bookReviewController.remove);

module.exports = router;
