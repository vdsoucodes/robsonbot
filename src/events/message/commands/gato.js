const axios = require("axios");

module.exports = async (msg) => {
  try {
    const res = await axios.get("https://api.thecatapi.com/v1/images/search");
    await msg.channel.send(res.data[0].url);
  } catch (error) {
    console.error("Failed to fetch cat:", error.message);
    await msg.channel.send("Não achei nenhum gatinho agora :(");
  }
};
