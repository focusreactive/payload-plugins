const shared = require("../../.releaserc.json");

// The release sets the version, and src/buildInfo.ts holds it too.
module.exports = {
  ...shared,
  plugins: shared.plugins.map((plugin) =>
    plugin[0] === "@semantic-release/git"
      ? [plugin[0], { ...plugin[1], assets: [...plugin[1].assets, "src/buildInfo.ts"] }]
      : plugin
  ),
};
