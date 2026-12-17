### Hey, there! 
#### Robson can do so many things that I can't even describe, but I'll try.

This project is about <b>Robson</b>, a discord bot who can do some simple things,
but very necessary for me and my friends over my particular discord server.
#### He can:
- Play fun audios;
- Show a scoreboard;
- Say some cool and fun messages on text channel;
- Show some cute kitty cat images.

Most of the commands are stored in a MongoDB database.
He's also an <b>API</b> whose endpoints are currently being consumed by his own webpage
made with love ❤️ by me.

#### Running

Requires Node.js 22+.

```bash
npm install
npm start
```

In the [Discord Developer Portal](https://discord.com/developers/applications), enable the
**Message Content** and **Server Members** privileged intents for the bot.

#### API authentication

Send the token from `POST /app/users/login` as `Authorization: Bearer <token>`.
Only logged-in users can create new users (`/app/users/signup`), except for the very first one.
A user can't delete their own account.

`GET /app/stats` (public) returns `{ online, servers, commands, uptimeHours }` for the web page.

#### Dependencies:

- discord.js 14, @discordjs/voice, @discordjs/opus, ffmpeg-static;
- @distube/ytdl-core (YouTube audio);
- express, cors, morgan;
- mongoose 8;
- bcrypt, jsonwebtoken;
- axios, dotenv.


That's my bot! 🤖️