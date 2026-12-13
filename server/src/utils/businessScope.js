function businessScopedFilter(authContext, filters = {}) {
  if (!authContext || !authContext.user || !authContext.businessId) {
    throw new TypeError('Authenticated business context is required');
  }
  return { ...filters, businessId: authContext.businessId };
}

module.exports = { businessScopedFilter };
