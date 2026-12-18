const mongoose = require("mongoose");

const connectDB = async (options) => {
  const { DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  const uri =
    process.env.MONGODB_URI ||
    `mongodb+srv://${encodeURIComponent(DB_USER)}:${encodeURIComponent(
      DB_PASSWORD
    )}@node-rest-shop.jg8pj.mongodb.net/${DB_NAME}?retryWrites=true&w=majority`;

  await mongoose.connect(uri, options);
  console.log("Database is connected.");
};

module.exports = connectDB;
