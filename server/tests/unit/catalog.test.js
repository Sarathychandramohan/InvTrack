const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const authorizeRoles = require('../../src/middleware/authorizeRoles');
const { createCatalogRouter } = require('../../src/routes/createCatalogRouter');
const createCatalogController = require('../../src/controllers/catalogController');
const { createCategoryService } = require('../../src/services/categoryService');
const { createProductService } = require('../../src/services/productService');
const { createSupplierService } = require('../../src/services/supplierService');
const {
  categoryCreateSchema,
  categoryUpdateSchema,
  categoryListQuerySchema,
  productCreateSchema,
  productUpdateSchema,
  productListQuerySchema,
  supplierCreateSchema,
  supplierUpdateSchema,
  supplierListQuerySchema,
} = require('../../src/validators/catalog');

const BUSINESS_A = 'business-a';
const BUSINESS_B = 'business-b';
const authA = { user: { _id: 'user-a', role: 'Owner' }, businessId: BUSINESS_A };
const authB = { user: { _id: 'user-b', role: 'Owner' }, businessId: BUSINESS_B };

function matches(record, filter) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === '$or') return expected.some((condition) => matches(record, condition));
    if (expected instanceof RegExp) return expected.test(String(record[key] || ''));
    if (expected && Array.isArray(expected.$in)) {
      return expected.$in.some((value) => String(value) === String(record[key]));
    }
    if (expected && typeof expected === 'object' && !(expected instanceof Date)) {
      return Object.entries(expected).every(([operator, value]) => {
        if (operator === '$ne') return String(record[key]) !== String(value);
        return false;
      });
    }
    return String(record[key]) === String(expected);
  });
}

function createModel(seed = []) {
  const records = seed.map((record) => ({ ...record }));
  let nextId = records.length;
  const calls = { find: [], findOne: [], findOneAndUpdate: [], create: [] };

  function query(resolve) {
    const result = {
      sort(value) { result.sortValue = value; return result; },
      skip(value) { result.skipValue = value; return result; },
      limit(value) { result.limitValue = value; return result; },
      lean() { return result; },
      select() { return result; },
      async exec() {
        return resolve({
          sort: result.sortValue,
          skip: result.skipValue || 0,
          limit: result.limitValue === undefined ? Infinity : result.limitValue,
        });
      },
    };
    return result;
  }

  const Model = {
    records,
    calls,
    async create(input) {
      calls.create.push(input);
      if (Model.createFailure) throw Model.createFailure;
      const record = {
        _id: `record-${++nextId}`,
        status: 'active',
        createdAt: new Date(),
        updatedAt: new Date(),
        ...input,
      };
      records.push(record);
      return record;
    },
    find(filter) {
      calls.find.push(filter);
      return query(({ sort, skip, limit }) => {
        let found = records.filter((record) => matches(record, filter));
        if (sort) {
          const [[field, direction]] = Object.entries(sort);
          found = found.sort((left, right) => (
            String(left[field] || '').localeCompare(String(right[field] || '')) * direction
          ));
        }
        return found.slice(skip, skip + limit);
      });
    },
    findOne(filter) {
      calls.findOne.push(filter);
      return query(() => records.find((record) => matches(record, filter)) || null);
    },
    findOneAndUpdate(filter, update) {
      calls.findOneAndUpdate.push(filter);
      return query(() => {
        const record = records.find((entry) => matches(entry, filter));
        if (!record) return null;
        Object.assign(record, update.$set, { updatedAt: new Date() });
        return record;
      });
    },
    countDocuments(filter) {
      return query(() => records.filter((record) => matches(record, filter)).length);
    },
  };
  return Model;
}

function categorySetup() {
  const Category = createModel();
  return { Category, service: createCategoryService({ CategoryModel: Category }) };
}

test('category operations derive tenant scope, map duplicate keys, and repeat soft deactivation', async () => {
  const { Category, service } = categorySetup();
  const created = await service.create(authA, { name: 'Dry Goods', businessId: BUSINESS_B });
  assert.equal(created.businessId, BUSINESS_A);
  assert.equal(Category.records[0].normalizedName, 'dry goods');

  await assert.rejects(service.get(authB, created.id), { status: 404 });
  await assert.rejects(service.update(authB, created.id, { name: 'Changed' }), { status: 404 });
  await assert.rejects(service.deactivate(authB, created.id), { status: 404 });
  assert.equal(Category.records[0].name, 'Dry Goods');

  const first = await service.deactivate(authA, created.id);
  const second = await service.deactivate(authA, created.id);
  assert.equal(first.status, 'inactive');
  assert.equal(second.status, 'inactive');
  assert.equal(Category.records.length, 1);
  assert.equal(Category.calls.findOneAndUpdate.length, 4);
  assert.deepEqual(
    Category.calls.findOne.slice(0, 2).map((filter) => filter.businessId),
    [BUSINESS_B, BUSINESS_B],
  );
  assert.deepEqual(
    Category.calls.findOne.slice(2).map((filter) => filter.businessId),
    [BUSINESS_A],
  );
  assert.deepEqual(
    Category.calls.findOneAndUpdate.map((filter) => filter.businessId),
    [BUSINESS_B, BUSINESS_B, BUSINESS_A, BUSINESS_A],
  );
  const allQueries = [...Category.calls.findOne, ...Category.calls.findOneAndUpdate];
  assert.equal(allQueries.every((filter) => (
    Object.prototype.hasOwnProperty.call(filter, 'businessId') && Boolean(filter.businessId)
  )), true);

  Category.createFailure = { code: 11000 };
  await assert.rejects(service.create(authA, { name: 'Duplicate' }), { status: 409 });
});

test('supplier and product operations derive tenant IDs and reject foreign-record access', async () => {
  const Supplier = createModel();
  const supplierService = createSupplierService({ SupplierModel: Supplier });
  const supplier = await supplierService.create(authA, { name: 'Supplier', businessId: BUSINESS_B });
  assert.equal(supplier.businessId, BUSINESS_A);
  assert.equal(Supplier.calls.create[0].businessId, BUSINESS_A);
  await assert.rejects(supplierService.update(authB, supplier.id, { name: 'Changed' }), { status: 404 });

  const Product = createModel();
  const Category = createModel();
  const productService = createProductService({ ProductModel: Product, CategoryModel: Category });
  const product = await productService.create(authA, {
    sku: 'SKU-01', name: 'Rice', unitOfMeasure: 'bag', businessId: BUSINESS_B,
  });
  assert.equal(product.businessId, BUSINESS_A);
  assert.equal(Product.calls.create[0].businessId, BUSINESS_A);
  await assert.rejects(productService.get(authB, product.id), { status: 404 });
});

test('product assignment requires an active category belonging to the same business', async () => {
  const Product = createModel();
  const Category = createModel([
    { _id: 'category-a', businessId: BUSINESS_A, name: 'Food', status: 'active' },
    { _id: 'category-b', businessId: BUSINESS_B, name: 'Other', status: 'active' },
    { _id: 'category-inactive', businessId: BUSINESS_A, name: 'Old', status: 'inactive' },
  ]);
  const service = createProductService({ ProductModel: Product, CategoryModel: Category });

  await assert.rejects(service.create(authA, {
    sku: 'RICE-1', name: 'Rice', unitOfMeasure: 'bag', categoryId: 'category-b',
  }), { status: 400 });
  await assert.rejects(service.create(authA, {
    sku: 'RICE-2', name: 'Rice', unitOfMeasure: 'bag', categoryId: 'category-inactive',
  }), { status: 400 });
  assert.deepEqual(Category.calls.findOne[0], {
    _id: 'category-b', status: 'active', businessId: BUSINESS_A,
  });
  assert.equal(Product.records.length, 0);

  const product = await service.create(authA, {
    sku: 'RICE-3', name: 'Rice', unitOfMeasure: 'bag', categoryId: 'category-a',
  });
  assert.equal(product.category.name, 'Food');
});

test('product category response lookup stays within the authenticated business', async () => {
  const Product = createModel([{
    _id: 'product-1', businessId: BUSINESS_A, categoryId: 'foreign-category',
    sku: 'RICE', name: 'Rice', unitOfMeasure: 'bag', status: 'active',
  }]);
  const Category = createModel([
    { _id: 'foreign-category', businessId: BUSINESS_B, name: 'Private', status: 'active' },
  ]);
  const service = createProductService({ ProductModel: Product, CategoryModel: Category });
  const result = await service.get(authA, 'product-1');
  assert.equal(result.category, null);
  assert.deepEqual(Category.calls.find[0], {
    _id: { $in: ['foreign-category'] },
    businessId: BUSINESS_A,
  });
});

test('catalog update validators reject business IDs and Mongo update operators', () => {
  assert.equal(categoryUpdateSchema.safeParse({ businessId: BUSINESS_B }).success, false);
  assert.equal(categoryUpdateSchema.safeParse({ $set: { name: 'Injected' } }).success, false);
  assert.equal(productUpdateSchema.safeParse({ businessId: BUSINESS_B }).success, false);
  assert.equal(supplierUpdateSchema.safeParse({ $unset: { status: 1 } }).success, false);
});

test('catalog routes allow Staff reads but deny Staff writes before service invocation', async (t) => {
  const app = express();
  app.use(express.json());
  let creates = 0;
  const controller = createCatalogController({
    list: async () => ({ data: [], pagination: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } }),
    create: async () => { creates += 1; return { id: 'new' }; },
    get: async () => ({ id: 'record' }),
    update: async () => ({ id: 'record' }),
    deactivate: async () => ({ id: 'record' }),
  });
  const router = createCatalogRouter({
    controller,
    authenticate: (req, res, next) => {
      req.auth = { user: { role: req.get('x-test-role') || 'Staff' }, businessId: BUSINESS_A };
      next();
    },
    authorizeRoles,
    createSchema: categoryCreateSchema,
    updateSchema: categoryUpdateSchema,
    listQuerySchema: categoryListQuerySchema,
  });
  app.use('/categories', router);
  app.use((error, req, res, next) => res.status(error.status || 500).json({ error: error.message }));
  const server = app.listen(0);
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = 'http://127.0.0.1:' + server.address().port + '/categories';

  const readResponse = await fetch(baseUrl);
  assert.equal(readResponse.status, 200);
  const writeResponse = await fetch(baseUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Denied' }),
  });
  assert.equal(writeResponse.status, 403);
  assert.equal(creates, 0);
});
