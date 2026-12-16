const { Router } = require("express");
const rankingController = require("../controllers/ranking.controller");
const { authenticateToken } = require("../middlewares/auth");

const router = Router();

router.get("/me/reviews", authenticateToken, rankingController.myReviews);

module.exports = router;
