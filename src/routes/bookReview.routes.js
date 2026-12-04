const { Router } = require("express");
const bookReviewController = require("../controllers/bookReview.controller");
const { optionalAuthenticateToken } = require("../middlewares/auth");

const router = Router();

router.route("/")
  .get(bookReviewController.list)
  .post(bookReviewController.create);

router.route("/:id")
  .get(bookReviewController.getById)
  .patch(optionalAuthenticateToken, bookReviewController.update)
  .delete(optionalAuthenticateToken, bookReviewController.remove);

module.exports = router;
