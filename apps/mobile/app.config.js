// Adds web-only settings on top of app.json.
// WEB_BASE_URL is the folder the website is served from, such as /couch-club-
// on GitHub Pages. Leave it unset to serve from the site root.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.WEB_BASE_URL ? { baseUrl: process.env.WEB_BASE_URL } : {}),
  },
});
