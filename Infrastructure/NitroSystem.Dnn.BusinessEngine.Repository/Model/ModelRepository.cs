using System;
using System.Linq;
using System.Threading.Tasks;
using System.Collections.Generic;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Shared.Enums;
using NitroSystem.Dnn.BusinessEngine.Abstractions.ORM.Contracts;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Contracts.Model;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Entities.Tables.Model;

namespace NitroSystem.Dnn.BusinessEngine.Repository.Model
{
    public class ModelRepository : IModelRepository
    {
        private readonly ISql _sql;

        public ModelRepository(ISql sql)
        {
            _sql = sql;
        }

        public async Task<Guid> AddAsync(ModelInfo objModelInfo)
        {
            return await _sql.InsertAsync<ModelInfo>(objModelInfo);
        }

        public async Task BulkInsertAsync(IReadOnlyList<ModelInfo> models)
        {
            await _sql.BulkInsertAsync<ModelInfo>(models);
        }

        public async Task<ModelInfo> GetAsync(Guid id)
        {
            return await _sql.GetAsync<ModelInfo>(id);
        }

        public async Task<IReadOnlyList<ModelInfo>> GetsAsync(Guid scenarioId, params string[] columns)
        {
            return await _sql.GetByScopeAsync<ModelInfo>(scenarioId, columns);
        }

        public async Task UpdateGroupAsync(Guid? groupId, Guid entityId)
        {
            await _sql.UpdateColumnAsync<ModelInfo>("GroupId", groupId, entityId);
        }

        public async Task<bool> UpdateAsync(ModelInfo objModelInfo, params string[] columns)
        {
            return await _sql.UpdateAsync<ModelInfo>(objModelInfo, columns);
        }

        public async Task<bool> DeleteAsync(Guid id)
        {
            return await _sql.DeleteAsync<ModelInfo>(id);
        }

        #region Stored Procedures

        public async Task<(IReadOnlyList<ModelInfo> Models, IReadOnlyList<ModelPropertyInfo> Properties, int? TotalCount)>
            GetsAsync(
            Guid scenarioId,
            int pageIndex,
            int pageSize,
            string searchText,
            ModelType? modelType,
            string sortBy)
        {
            var results = await _sql.ExecuteStoredProcedureMultipleAsync<int?, ModelInfo, ModelPropertyInfo>(
                    "dbo.BusinessEngine_Studio_GetModelsWithProperties", "BE_Models_Studio_GetModelsWithProperties_",
                    new
                    {
                        ScenarioId = scenarioId,
                        SearchText = searchText,
                        ModelType = modelType,
                        PageIndex = pageIndex,
                        PageSize = pageSize,
                        SortBy = sortBy
                    });

            var totalCount = results.Item1.Any()
                ? results.Item1.First()
                : 0;

            return (results.Item2, results.Item3, totalCount);
        }

        public async Task<IReadOnlyList<ModelPropertyInfo>> GetsAsModuleVariables(Guid moduleId)
        {
            return await _sql.ExecuteStoredProcedureAsListAsync<ModelPropertyInfo>(
                "dbo.BusinessEngine_Studio_GetModelPropertiesAsModuleVariables", "BE_Modules_Variables__Studio_ModelProps",
            new
            {
                ModuleId = moduleId
            });
        }


        #endregion
    }
}
