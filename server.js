require("dotenv").config();
const { app, connectDB, client } = require("./src/app");
const PORT = process.env.PORT || 3000;

async function main() {
  await connectDB();
  app.listen(PORT, () => {
    console.log("Connected to port: ", PORT);
  });
  await client.login(process.env.token);
}
// start
main().catch((error) => {
  console.error("Failed to start:", error);
  process.exit(1);
});
