using System;
using System.Threading.Tasks;
using System.Collections.Generic;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Shared.Enums;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Entities.Tables.Model;

namespace NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Contracts.Model
{
    public interface IModelRepository
    {
        Task<Guid> AddAsync(ModelInfo objModelInfo);
        Task BulkInsertAsync(IReadOnlyList<ModelInfo> models);

        Task<ModelInfo> GetAsync(Guid id);
        Task<IReadOnlyList<ModelInfo>> GetsAsync(Guid scenarioId, params string[] columns);
        Task<(IReadOnlyList<ModelInfo> Models, IReadOnlyList<ModelPropertyInfo> Properties, int? TotalCount)> GetsAsync(
            Guid scenarioId,
            int pageIndex,
            int pageSize,
            string searchText,
            ModelType? modelType,
            string sortBy);
        Task<IReadOnlyList<ModelPropertyInfo>> GetsAsModuleVariables(Guid moduleId);

        Task UpdateGroupAsync(Guid? groupId, Guid entityId);
        Task<bool> UpdateAsync(ModelInfo objModelInfo, params string[] columns);

        Task<bool> DeleteAsync(Guid id);
    }
}
