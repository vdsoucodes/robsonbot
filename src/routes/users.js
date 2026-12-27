const express = require("express");
const router = express.Router();
const usersController = require("../controllers/users");
const { checkAuth, requireAdmin } = require("../middlewares/checkAuth");

router.get("/me", checkAuth, usersController.getMe);
router.get("/get", checkAuth, requireAdmin, usersController.getUsers);
router.post("/signup", usersController.requireAdminUnlessFirstUser, usersController.addUser);
router.post("/login", usersController.userLogin);
router.patch("/:id/role", checkAuth, requireAdmin, usersController.setRole);
router.delete("/delete/:id", checkAuth, requireAdmin, usersController.deleteUser);

module.exports = router;
