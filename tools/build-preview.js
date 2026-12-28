/**
 * 生成浏览器预览页：把 game.js 和 src/ 下的模块打成单文件 preview.html。
 * 双击 preview.html 就能在浏览器里试玩，不需要微信开发者工具。
 * node tools/build-preview.js
 */
var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
var modules = [
  'src/config.js',
  'src/sfx-data.js',
  'src/audio.js',
  'src/logic.js',
  'src/park.js',
  'src/platform.js',
  'src/cloud.js',
  'src/render.js',
  'game.js'
];

// 防止新增模块忘记加入打包清单，导致预览页加载时 module not found 空白页
var moduleSet = {};
modules.forEach(function (name) { moduleSet[name] = true; });
modules.forEach(function (name) {
  var code = fs.readFileSync(path.join(root, name), 'utf8');
  var re = /require\(\s*['"]\.\/([^'"]+)['"]\s*\)/g, m;
  while ((m = re.exec(code))) {
    var dep = m[1].indexOf('src/') === 0 ? m[1] : 'src/' + m[1];
    if (!moduleSet[dep]) throw new Error(name + ' 依赖 ' + dep + '，但未加入打包清单');
  }
});

function wrap(name, code) {
  return (
    '__define(' + JSON.stringify(name) + ', function (require, module) {\n' +
    code +
    '\n});\n'
  );
}

var bundle = modules.map(function (name) {
  var code = fs.readFileSync(path.join(root, name), 'utf8');
  return wrap(name, code);
}).join('\n');

// 把 assets/avatars 下的图片内联成 base64 映射，供浏览器预览用（单文件无外部依赖）
var avatarMap = {};
var avatarsDir = path.join(root, 'assets', 'avatars');
if (fs.existsSync(avatarsDir)) {
  fs.readdirSync(avatarsDir).filter(function (f) { return /\.(webp|png)$/.test(f); }).forEach(function (f) {
    var buf = fs.readFileSync(path.join(avatarsDir, f));
    var mime = /\.png$/.test(f) ? 'image/png' : 'image/webp';
    avatarMap['assets/avatars/' + f] = 'data:' + mime + ';base64,' + buf.toString('base64');
  });
}
var avatarScript = 'window.__avatarData = ' + JSON.stringify(avatarMap) + ';';

var html = [
  '<!DOCTYPE html>',
  '<html lang="zh-CN">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">',
  '<title>捏泡泡砰砰 · 浏览器预览</title>',
  '<style>',
  '  html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; background: #E8F1FA; }',
  '  body { display: flex; justify-content: center; }',
  '  #game { display: block; touch-action: manipulation; }',
  '</style>',
  '</head>',
  '<body>',
  '<canvas id="game"></canvas>',
  '<script>',
  avatarScript,
  'var __modules = {};',
  'function __define(name, factory) { __modules[name] = { factory: factory, exports: null }; }',
  'function __require(request) {',
  '  var name = request.replace(/^\\.\\//, "");',
  '  var mod = __modules[name] || __modules["src/" + name];',
  '  if (!mod) throw new Error("module not found: " + request);',
  '  if (!mod.exports) {',
  '    var module = { exports: {} };',
  '    mod.factory(__require, module);',
  '    mod.exports = module.exports;',
  '  }',
  '  return mod.exports;',
  '}',
  '</script>',
  '<script>',
  bundle,
  '</script>',
  '<script>',
  '__require("game.js");',
  '</script>',
  '</body>',
  '</html>',
  ''
].join('\n');

var out = path.join(root, 'preview.html');
fs.writeFileSync(out, html, 'utf8');
console.log('已生成 ' + out + ' (' + (html.length / 1024).toFixed(1) + ' KB)');
