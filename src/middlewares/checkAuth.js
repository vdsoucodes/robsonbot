const jwt = require("jsonwebtoken");
const Users = require("../models/user");

const ROLES = ["admin", "guest"];

// Accepts "Authorization: Bearer <token>" (standard) and, for compatibility with
// the existing web page, the old "Authentication: Bearer <token>" header.
// The role is read from the database on every request, so a role change or a deleted
// account counts right away, not only when the token expires.
const checkAuth = async (req, res, next) => {
  try {
    const header = req.headers.authorization || req.headers.authentication || "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || !token) throw new Error("Missing bearer token");
    const payload = jwt.verify(token, process.env.JWT_KEY, { algorithms: ["HS256"] });
    const user = await Users.findById(payload.userId).select("username role").lean();
    if (!user) throw new Error("The user no longer exists");
    req.userData = { userId: String(user._id), username: user.username, role: user.role || "guest" };
  } catch (error) {
    console.log("Auth error:", error.message);
    return res.status(401).json({
      message: "Authentication failed",
      success: false,
    });
  }
  return next();
};

/** Use after checkAuth: lets only admins through. */
const requireAdmin = (req, res, next) => {
  if (req.userData && req.userData.role === "admin") return next();
  return res.status(403).json({ message: "Only admins can do this", success: false });
};

module.exports = checkAuth;
module.exports.checkAuth = checkAuth;
module.exports.requireAdmin = requireAdmin;
module.exports.ROLES = ROLES;
