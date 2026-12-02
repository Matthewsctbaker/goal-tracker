#!/bin/bash
# Build step for the Goal Tracker:
#   1. Compile app.jsx -> app.js (Node + @babel/standalone, works on macOS and Linux)
#   2. Stamp a fresh cache-busting version onto every asset URL in index.html
# Run this before every commit/push so users always get the latest code.
set -e
cd "$(dirname "$0")"

# 1. Compile JSX -> JS (Babel is installed once into .build/, which git ignores)
[ -d .build/node_modules/@babel/standalone ] || npm install --silent --no-save --prefix .build @babel/standalone@7.26.4
node -e '
const B = require("./.build/node_modules/@babel/standalone");
const fs = require("fs");
fs.writeFileSync("app.js", B.transform(fs.readFileSync("app.jsx", "utf8"), { presets: ["react"] }).code);
'

# 2. Cache-bust: rewrite every ?v=NNN to the current epoch seconds (portable sed)
VER=$(date +%s)
sed -E "s/\?v=[0-9]+/?v=$VER/g" index.html > index.html.tmp && mv index.html.tmp index.html
echo "Built app.js and stamped assets with version $VER"
