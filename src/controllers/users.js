const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const Users = require("../models/user");
const checkAuth = require("../middlewares/checkAuth");

const MIN_PASSWORD_LENGTH = 8;

const readCredentials = (body = {}) => ({
  username: typeof body.username === "string" ? body.username.trim() : "",
  name: typeof body.name === "string" ? body.name.trim() : "",
  password: typeof body.password === "string" ? body.password : "",
});

/**
 * Sign-up is closed to the public: only a logged-in user can create new users.
 * The only exception is the very first user, so the system can be bootstrapped.
 */
exports.requireAuthUnlessFirstUser = async (req, res, next) => {
  try {
    const total = await Users.estimatedDocumentCount();
    if (total === 0) return next();
    return checkAuth(req, res, next);
  } catch (error) {
    console.log("Error", error);
    return res.status(500).json({ success: false });
  }
};

exports.addUser = async (req, res) => {
  const { username, name, password } = readCredentials(req.body);
  if (!username || !name || !password) {
    return res.status(400).json({
      message: "username, name and password are required",
      success: false,
    });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      message: `password must have at least ${MIN_PASSWORD_LENGTH} characters`,
      success: false,
    });
  }
  try {
    if (await Users.exists({ username })) {
      return res.status(409).json({ message: "Conflict", success: false });
    }
    const hash = await bcrypt.hash(password, 10);
    const user = await new Users({
      _id: new mongoose.Types.ObjectId(),
      username,
      name,
      password: hash,
    }).save();
    return res.status(201).json({
      message: "User created successfully",
      saveUser: { _id: user._id, username: user.username, name: user.name },
    });
  } catch (error) {
    console.log("Error: ", error);
    return res.status(500).json({ message: "fail", success: false });
  }
};

exports.getUsers = async (req, res) => {
  try {
    const users = await Users.find().select("_id name username createdAt");
    return res.status(200).json({ Total: users.length, users });
  } catch (error) {
    console.log("Error:", error);
    return res.status(500).json({ success: false });
  }
};

exports.userLogin = async (req, res) => {
  const { username, password } = readCredentials(req.body);
  const authFailed = () =>
    res.status(401).json({ message: "Authentication failed", success: false });
  if (!username || !password) return authFailed();

  try {
    const user = await Users.findOne({ username });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return authFailed();
    }
    const token = jwt.sign(
      { userId: user._id, username: user.username },
      process.env.JWT_KEY,
      { expiresIn: "1h" }
    );
    return res.status(200).json({
      message: "Authentication done successfully",
      success: true,
      token,
    });
  } catch (error) {
    console.log("Error during login", error);
    return res.status(500).json({ success: false });
  }
};

exports.deleteUser = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid id", success: false });
  }
  if (String(req.params.id) === String(req.userData.userId)) {
    return res.status(400).json({
      message: "You can't delete your own account",
      success: false,
    });
  }
  try {
    const deleted = await Users.findByIdAndDelete(req.params.id).select("_id name username");
    if (!deleted) {
      return res.status(404).json({ message: "Not found", success: false });
    }
    return res.status(200).json({ message: "delete user", success: true, deleteUser: deleted });
  } catch (error) {
    console.log("Error", error);
    return res.status(500).json({ message: "delete user", success: false });
  }
};
