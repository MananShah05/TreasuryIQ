require("esbuild").buildSync({
  entryPoints: ["frontend/main.jsx"],
  bundle: true,
  minify: true,
  outfile: "static/app.js",
  legalComments: "linked",
  define: { "process.env.NODE_ENV": '"production"' },
  nodePaths: process.env.NODE_PATH
    ? process.env.NODE_PATH.split(require("path").delimiter)
    : [],
});
