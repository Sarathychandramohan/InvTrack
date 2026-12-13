const test = require('node:test');
const assert = require('node:assert/strict');
const Category = require('../../src/models/Category');
const Product = require('../../src/models/Product');
const Supplier = require('../../src/models/Supplier');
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

const businessId = '64b000000000000000000001';

test('category schema normalizes its unique key and declares business-scoped indexes', async () => {
  const category = new Category({ businessId, name: '  Dry Goods  ' });
  await category.validate();
  assert.equal(category.normalizedName, 'dry goods');
  assert.ok(Category.schema.indexes().some(([keys, options]) => (
    keys.businessId === 1 && keys.normalizedName === 1 && options.unique === true
  )));
});

test('product schema allows an optional category and declares business SKU uniqueness', async () => {
  const product = new Product({
    businessId,
    sku: ' ab-123 ',
    name: 'Rice',
    unitOfMeasure: 'bag',
  });
  await product.validate();
  assert.equal(product.categoryId, undefined);
  assert.equal(product.sku, 'AB-123');
  assert.ok(Product.schema.indexes().some(([keys, options]) => (
    keys.businessId === 1 && keys.sku === 1 && options.unique === true
  )));
});

test('supplier schema declares tenant listing index without unique supplier contact assumptions', () => {
  const indexes = Supplier.schema.indexes();
  assert.ok(indexes.some(([keys]) => keys.businessId === 1 && keys.status === 1));
  assert.equal(indexes.some(([, options]) => options.unique === true), false);
});

test('catalog create and update validators reject tenant/status fields and empty patches', () => {
  assert.equal(categoryCreateSchema.safeParse({ name: 'Food', businessId }).success, false);
  assert.equal(categoryCreateSchema.safeParse({ name: 'Food', status: 'inactive' }).success, false);
  assert.equal(categoryUpdateSchema.safeParse({}).success, false);
  assert.equal(productCreateSchema.safeParse({
    sku: 'A-1', name: 'Rice', unitOfMeasure: 'bag', businessId,
  }).success, false);
  assert.equal(productUpdateSchema.safeParse({ status: 'inactive' }).success, false);
  assert.equal(supplierCreateSchema.safeParse({ name: 'Supplier', businessId }).success, false);
  assert.equal(supplierUpdateSchema.safeParse({}).success, false);
});

test('product category validation accepts an optional valid ID and null for clearing', () => {
  const validProduct = productCreateSchema.safeParse({
    sku: 'a-1', name: 'Rice', unitOfMeasure: 'bag', categoryId: businessId,
  });
  assert.equal(validProduct.success, true);
  assert.equal(validProduct.data.sku, 'A-1');
  assert.equal(productUpdateSchema.safeParse({ categoryId: null }).success, true);
  assert.equal(productCreateSchema.safeParse({
    sku: 'a-1', name: 'Rice', unitOfMeasure: 'bag', categoryId: 'not-an-id',
  }).success, false);
});

test('pagination applies defaults, caps limit, and allows only resource sort fields', () => {
  assert.deepEqual(categoryListQuerySchema.parse({}), {
    page: 1, limit: 20, sortBy: 'createdAt', sortOrder: 'desc',
  });
  assert.equal(productListQuerySchema.parse({ limit: '250' }).limit, 100);
  assert.equal(supplierListQuerySchema.safeParse({ sortBy: 'email' }).success, false);
  assert.equal(categoryListQuerySchema.safeParse({ businessId }).success, false);
  assert.equal(productListQuerySchema.safeParse({ categoryId: 'invalid' }).success, false);
});
