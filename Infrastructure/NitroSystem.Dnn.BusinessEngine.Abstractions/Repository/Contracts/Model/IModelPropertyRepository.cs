using System;
using System.Threading.Tasks;
using System.Collections.Generic;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Entities.Tables.Model;

namespace NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Contracts.Model
{
    public interface IModelPropertyRepository
    {
        Task<Guid> AddAsync(ModelPropertyInfo objModelPropertyInfo);
        Task BulkInsertAsync(IReadOnlyList<ModelPropertyInfo> properties);

        Task<ModelPropertyInfo> GetAsync(Guid id);
        Task<IReadOnlyList<ModelPropertyInfo>> GetsAsync(Guid modelId, params string[] columns);
        Task<IReadOnlyList<ModelPropertyInfo>> GetsAsync(params string[] columns);

        Task<bool> UpdateAsync(ModelPropertyInfo objModelPropertyInfo, params string[] columns);

        Task<bool> DeleteAsync(Guid id);
        Task<bool> DeletesAsync(Guid modelId);
    }
}
