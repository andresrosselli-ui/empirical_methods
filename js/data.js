// Loads a data file. Uses the bundled copy in data/site_data.js when present, so the site also
// works when index.html is opened directly from disk (browsers block fetch() for file:// pages).
window.loadData = function (path) {
  const bundle = window.SITE_DATA || {};
  if (path in bundle) return Promise.resolve(bundle[path]);
  return fetch(path).then(r => {
    if (!r.ok) throw new Error(path + ": " + r.status);
    return r.json();
  });
};
