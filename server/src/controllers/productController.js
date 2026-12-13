const createCatalogController = require('./catalogController');

module.exports = function createProductController(service) {
  return createCatalogController(service);
};
