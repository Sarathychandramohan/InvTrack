const createCatalogController = require('./catalogController');

module.exports = function createSupplierController(service) {
  return createCatalogController(service);
};
