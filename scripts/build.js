#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
let html = read("src/app.template.html");
for (const [marker, file] of [["@@MODEL_DATA@@","model/model.json"],["@@MODEL_CODE@@","src/model.js"],["@@APP_CODE@@","src/app.js"]]) {
  let content = read(file).trim();
  if (marker === "@@MODEL_DATA@@") content = content.replace(/</g, "\\u003c");
  if (html.split(marker).length !== 2) throw new Error("Missing or repeated marker: " + marker);
  html = html.replace(marker, () => content);
}
const output = path.join(root, "app.html");
if (process.argv.includes("--check")) {
  if (fs.readFileSync(output, "utf8") !== html) throw new Error("app.html is out of date. Run node scripts/build.js.");
  console.log("app.html matches its sources");
} else {
  fs.writeFileSync(output, html);
  console.log("Built app.html");
}
