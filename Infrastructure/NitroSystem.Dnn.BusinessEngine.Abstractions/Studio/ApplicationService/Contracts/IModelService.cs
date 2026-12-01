using System;
using System.Threading.Tasks;
using System.Collections.Generic;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Shared.Enums;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Studio.ApplicationService.ListItems;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Studio.ApplicationService.ViewModels.Model;

namespace NitroSystem.Dnn.BusinessEngine.Abstractions.Studio.ApplicationService.Contracts
{
    public interface IModelService
    {
        Task<(IEnumerable<ModelViewModel> Items, int? TotalCount)> GetModelsViewModelAsync(
            Guid scenarioId,
            int pageIndex,
            int pageSize,
            string searchText,
            ModelType? modelType,
            string sortBy);
        Task<IEnumerable<ModelListItem>> GetModelsListItemAsync(Guid scenarioId, string sortBy = "ViewOrder");
        Task<ModelViewModel> GetModelViewModelAsync(Guid modelId);

        Task<Guid> CreateModelAsync(ModelViewModel model, string relativePath, string basePath);
        Task UpdateAppMopdelGroupAsync(Guid? groupId, Guid modelId);

        Task<bool> DeleteModelAsync(Guid modelId);
    }
}
