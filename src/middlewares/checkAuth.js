const jwt = require("jsonwebtoken");

// Accepts "Authorization: Bearer <token>" (standard) and, for compatibility with
// the existing web page, the old "Authentication: Bearer <token>" header.
module.exports = (req, res, next) => {
  try {
    const header = req.headers.authorization || req.headers.authentication || "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || !token) throw new Error("Missing bearer token");
    req.userData = jwt.verify(token, process.env.JWT_KEY, { algorithms: ["HS256"] });
    next();
  } catch (error) {
    console.log("Auth error:", error.message);
    return res.status(401).json({
      message: "Authentication failed",
      success: false,
    });
  }
};
