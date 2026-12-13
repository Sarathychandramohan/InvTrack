const createCatalogController = require('./catalogController');

module.exports = function createCategoryController(service) {
  return createCatalogController(service);
};
