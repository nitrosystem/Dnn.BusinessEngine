using System;
using System.Threading.Tasks;
using System.Collections.Generic;
using NitroSystem.Dnn.BusinessEngine.Abstractions.ORM.Contracts;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Contracts.Model;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Entities.Tables.Model;

namespace NitroSystem.Dnn.BusinessEngine.Repository.Model
{
    public class ModelPropertyRepository : IModelPropertyRepository
    {
        private readonly ISql _sql;

        public ModelPropertyRepository(ISql sql)
        {
            _sql = sql;
        }

        public async Task<Guid> AddAsync(ModelPropertyInfo objModelPropertyInfo)
        {
            return await _sql.InsertAsync<ModelPropertyInfo>(objModelPropertyInfo);
        }

        public async Task BulkInsertAsync(IReadOnlyList<ModelPropertyInfo> properties)
        {
            await _sql.BulkInsertAsync<ModelPropertyInfo>(properties);
        }

        public async Task<ModelPropertyInfo> GetAsync(Guid id)
        {
            return await _sql.GetAsync<ModelPropertyInfo>(id);
        }

        public async Task<IReadOnlyList<ModelPropertyInfo>> GetsAsync(Guid modelId, params string[] columns)
        {
            return await _sql.GetByScopeAsync<ModelPropertyInfo>(modelId, columns);
        }

        public async Task<IReadOnlyList<ModelPropertyInfo>> GetsAsync(params string[] columns)
        {
            return await _sql.GetAllAsync<ModelPropertyInfo>(columns);
        }

        public async Task<bool> UpdateAsync(ModelPropertyInfo objModelPropertyInfo, params string[] columns)
        {
            return await _sql.UpdateAsync<ModelPropertyInfo>(objModelPropertyInfo, columns);
        }

        public async Task<bool> DeleteAsync(Guid id)
        {
            return await _sql.DeleteAsync<ModelPropertyInfo>(id);
        }

        public async Task<bool> DeletesAsync(Guid modelId)
        {
            return await _sql.DeleteByScopeAsync<ModelPropertyInfo>(modelId);
        }
    }
}
