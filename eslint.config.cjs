const globals = require("globals");

module.exports = [
  {
    ignores: [
      "**/.*",
      "node_modules/**",
      "tools_local/**",
      "config/**",
      "build-output/**",
      "dist/**",
      "out/**",
    ],
  },
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "script",
      parserOptions: { ecmaFeatures: { globalReturn: true } },
      globals: { ...globals.es2021, ...globals.node, ...globals.browser },
    },
    linterOptions: { reportUnusedDisableDirectives: "off" },
    rules: {
      "no-unused-vars": ["warn", { args: "after-used", caughtErrors: "none", ignoreRestSiblings: true }],
      "no-unreachable": "warn",
      "no-constant-condition": ["warn", { checkLoops: false }],
    },
  },
];
