const Category = require('../models/Category');
const { createCatalogService } = require('./catalogService');

function createCategoryService({ CategoryModel = Category } = {}) {
  return createCatalogService({
    Model: CategoryModel,
    resourceName: 'Category',
    searchableFields: ['name'],
    sortFields: ['name', 'createdAt', 'updatedAt'],
    prepareCreate: (input) => ({
      ...input,
      normalizedName: input.name.trim().toLowerCase(),
    }),
    prepareUpdate: (input) => ({
      ...input,
      ...(input.name !== undefined ? { normalizedName: input.name.trim().toLowerCase() } : {}),
    }),
  });
}

module.exports = { createCategoryService };
