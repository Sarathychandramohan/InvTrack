const { businessScopedFilter } = require('../utils/businessScope');

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function publicRecord(document) {
  const record = document && typeof document.toObject === 'function'
    ? document.toObject()
    : { ...document };
  record.id = String(record._id || record.id);
  delete record._id;
  delete record.__v;
  delete record.normalizedName;
  if (record.businessId !== undefined) record.businessId = String(record.businessId);
  if (record.categoryId) record.categoryId = String(record.categoryId);
  return record;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
}

function asPromise(query) {
  return typeof query.exec === 'function' ? query.exec() : query;
}

function createCatalogService({
  Model,
  resourceName,
  searchableFields,
  sortFields,
  extraFilters = () => ({}),
  prepareCreate = (input) => input,
  prepareUpdate = (input) => input,
  decorateRecords = async (records) => records,
}) {
  function scoped(authContext, filters = {}) {
    return businessScopedFilter(authContext, filters);
  }

  function listFilter(authContext, query) {
    const filters = { ...extraFilters(query) };
    if (query.status) filters.status = query.status;
    if (query.q) {
      const search = new RegExp(escapeRegex(query.q), 'i');
      filters.$or = searchableFields.map((field) => ({ [field]: search }));
    }
    return scoped(authContext, filters);
  }

  async function list(authContext, query) {
    if (!sortFields.includes(query.sortBy)) {
      throw httpError(400, 'Unsupported sort field');
    }
    const page = Number.isSafeInteger(query.page) && query.page > 0 ? query.page : 1;
    const limit = Number.isSafeInteger(query.limit) && query.limit > 0
      ? Math.min(query.limit, 100)
      : 20;
    const filter = listFilter(authContext, query);
    const direction = query.sortOrder === 'asc' ? 1 : -1;
    const sort = { [query.sortBy]: direction, _id: direction };
    let findQuery = Model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit);
    if (typeof findQuery.lean === 'function') findQuery = findQuery.lean();
    const [documents, totalItems] = await Promise.all([
      asPromise(findQuery),
      asPromise(Model.countDocuments(filter)),
    ]);
    const records = await decorateRecords(documents.map(publicRecord), authContext.businessId);
    return {
      data: records,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages: Math.ceil(totalItems / limit),
      },
    };
  }

  async function get(authContext, id) {
    const document = await asPromise(Model.findOne(scoped(authContext, { _id: id })));
    if (!document) throw httpError(404, `${resourceName} not found`);
    const [record] = await decorateRecords([publicRecord(document)], authContext.businessId);
    return record;
  }

  async function create(authContext, input) {
    const values = await prepareCreate(input, authContext);
    try {
      const document = await Model.create({
        ...values,
        businessId: authContext.businessId,
        status: 'active',
      });
      const [record] = await decorateRecords([publicRecord(document)], authContext.businessId);
      return record;
    } catch (cause) {
      if (cause && cause.code === 11000) {
        throw httpError(409, `A ${resourceName.toLowerCase()} with that unique value already exists`);
      }
      throw cause;
    }
  }

  async function update(authContext, id, input) {
    const values = await prepareUpdate(input, authContext);
    try {
      const document = await asPromise(Model.findOneAndUpdate(
        scoped(authContext, { _id: id, status: 'active' }),
        { $set: values },
        { new: true, runValidators: true },
      ));
      if (!document) throw httpError(404, `${resourceName} not found`);
      const [record] = await decorateRecords([publicRecord(document)], authContext.businessId);
      return record;
    } catch (cause) {
      if (cause && cause.code === 11000) {
        throw httpError(409, `A ${resourceName.toLowerCase()} with that unique value already exists`);
      }
      throw cause;
    }
  }

  async function deactivate(authContext, id) {
    const filter = scoped(authContext, { _id: id });
    const changed = await asPromise(Model.findOneAndUpdate(
      { ...filter, status: 'active' },
      { $set: { status: 'inactive' } },
      { new: true, runValidators: true },
    ));
    const document = changed || await asPromise(Model.findOne(filter));
    if (!document) throw httpError(404, `${resourceName} not found`);
    const [record] = await decorateRecords([publicRecord(document)], authContext.businessId);
    return record;
  }

  return { list, get, create, update, deactivate };
}

module.exports = { createCatalogService, httpError, publicRecord };
