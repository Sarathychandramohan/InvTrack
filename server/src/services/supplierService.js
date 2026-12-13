const Supplier = require('../models/Supplier');
const { createCatalogService } = require('./catalogService');

function createSupplierService({ SupplierModel = Supplier } = {}) {
  return createCatalogService({
    Model: SupplierModel,
    resourceName: 'Supplier',
    searchableFields: ['name', 'contactName', 'email'],
    sortFields: ['name', 'createdAt', 'updatedAt'],
  });
}

module.exports = { createSupplierService };
