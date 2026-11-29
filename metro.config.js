// metro.config.js
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// server/ and tools/ are separate Node projects, not part of the phone app
const excludeFolder = (name) => {
  const folder = path.join(__dirname, name).replace(/[\\/.^$*+?()[\]{}|]/g, "\\$&");
  return new RegExp(`^${folder}[\\\\/].*$`);
};

config.resolver.blockList = [
  ...[].concat(config.resolver.blockList ?? []),
  excludeFolder("server"),
  excludeFolder("tools"),
  excludeFolder("admin-web"),
];

module.exports = config;
