const Product = require('../models/Product');
const Category = require('../models/Category');
const { businessScopedFilter } = require('../utils/businessScope');
const { createCatalogService, httpError } = require('./catalogService');

function execute(query) {
  return typeof query.exec === 'function' ? query.exec() : query;
}

function createProductService({ ProductModel = Product, CategoryModel = Category } = {}) {
  async function requireActiveCategory(categoryId, authContext) {
    const category = await execute(CategoryModel.findOne(businessScopedFilter(authContext, {
      _id: categoryId,
      status: 'active',
    })));
    if (!category) throw httpError(400, 'Category is invalid or unavailable');
  }

  async function prepare(input, authContext) {
    if (input.categoryId) await requireActiveCategory(input.categoryId, authContext);
    return input;
  }

  async function decorate(records, businessId) {
    const categoryIds = [...new Set(records
      .map((record) => record.categoryId && String(record.categoryId))
      .filter(Boolean))];
    if (categoryIds.length === 0) {
      return records.map((record) => ({ ...record, category: null }));
    }
    const query = CategoryModel.find({
      _id: { $in: categoryIds },
      businessId,
    });
    let categoryQuery = query.select('_id name status');
    if (typeof categoryQuery.lean === 'function') categoryQuery = categoryQuery.lean();
    const categories = await execute(categoryQuery);
    const byId = new Map(categories.map((category) => [String(category._id), {
      id: String(category._id),
      name: category.name,
      status: category.status,
    }]));
    return records.map((record) => ({
      ...record,
      category: byId.get(String(record.categoryId)) || null,
    }));
  }

  return createCatalogService({
    Model: ProductModel,
    resourceName: 'Product',
    searchableFields: ['name', 'sku'],
    sortFields: ['name', 'sku', 'createdAt', 'updatedAt'],
    extraFilters: (query) => (query.categoryId ? { categoryId: query.categoryId } : {}),
    prepareCreate: prepare,
    prepareUpdate: prepare,
    decorateRecords: decorate,
  });
}

module.exports = { createProductService };
