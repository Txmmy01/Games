"use strict";
const fs=require("node:fs");
const files=["server.js","dev-platform.js","public/code/platform.js","public/app.js","public/chat.js","public/portal-enhance.js","public/code/code.js","public/games/ollama/app.js","public/games/arcade20/game.js","public/games/legends/game.js","public/multiplayer/app.js","community.js","public/community/community.js"];
for(const file of files){if(!fs.existsSync(file)){if(["public/games/ollama/app.js","public/games/arcade20/game.js","public/games/legends/game.js"].includes(file))continue;throw new Error("Missing required file: "+file)};const {spawnSync}=require("node:child_process");const r=spawnSync(process.execPath,["--check",file],{encoding:"utf8"});if(r.status!==0)throw new Error(file+": "+(r.stderr||r.stdout));console.log("OK",file)}
