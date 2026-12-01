using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Core.Contracts;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Contracts.Model;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Contracts.Base;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Entities.Tables.Model;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Shared.Enums;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Studio.ApplicationService.Contracts;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Studio.ApplicationService.ListItems;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Studio.ApplicationService.ViewModels.Model;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Studio.Engine.BuildType;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Studio.Engine.BuildType.Contracts;
using NitroSystem.Dnn.BusinessEngine.Core.ImportExport.Contracts;
using NitroSystem.Dnn.BusinessEngine.Core.ImportExport.Enums;
using NitroSystem.Dnn.BusinessEngine.Core.ImportExport.Export;
using NitroSystem.Dnn.BusinessEngine.Core.ImportExport.Import;
using NitroSystem.Dnn.BusinessEngine.Core.Reflection.TypeGeneration.Models;
using NitroSystem.Dnn.BusinessEngine.Shared.Mapper;

namespace NitroSystem.Dnn.BusinessEngine.Studio.ApplicationService.Model
{
    public class ModelService : IModelService, IExportable, IImportable
    {
        private readonly IUnitOfWork _unitOfWork;
        private readonly IBuildTypeRunner _buildTypeRunner;
        private readonly IModelRepository _modelRepository;
        private readonly IModelPropertyRepository _modelPropertyRepository;
        private readonly IScenarioRepository _scenarioRepository;

        public ModelService(
            IUnitOfWork unitOfWork,
            IBuildTypeRunner buildTypeRunner,
            IModelRepository modelRepository,
            IModelPropertyRepository modelPropertyRepository,
            IScenarioRepository scenarioRepository)
        {
            _unitOfWork = unitOfWork;
            _buildTypeRunner = buildTypeRunner;
            _modelRepository = modelRepository;
            _modelPropertyRepository = modelPropertyRepository;
            _scenarioRepository = scenarioRepository;
        }

        public async Task<(IEnumerable<ModelViewModel> Items, int? TotalCount)> GetModelsViewModelAsync(
            Guid scenarioId,
            int pageIndex,
            int pageSize,
            string searchText,
            ModelType? modelType,
            string sortBy)
        {
            var results = await _modelRepository.GetsAsync(scenarioId, pageIndex, pageSize, searchText, modelType, sortBy);
            var result = HybridMapper.MapWithChildren<ModelInfo, ModelViewModel,
                                                ModelPropertyInfo, ModelPropertyViewModel>(
                results.Models,
                results.Properties,
                parentKeySelector: p => p.Id,
                childKeySelector: c => c.ModelId,
                assignChildren: (parent, childs) => parent.Properties = childs
            );

            return (result, results.TotalCount);
        }

        public async Task<IEnumerable<ModelListItem>> GetModelsListItemAsync(Guid scenarioId, string sortBy)
        {
            var models = await _modelRepository.GetsAsync(scenarioId, sortBy);
            var properties = await _modelPropertyRepository.GetsAsync("ViewOrder");

            return HybridMapper.MapWithChildren<ModelInfo, ModelListItem, ModelPropertyInfo, ModelPropertyListItem>(
                models,
                properties,
                parentKeySelector: p => p.Id,
                childKeySelector: c => c.ModelId,
                assignChildren: (parent, childs) => parent.Properties = childs
            );
        }

        public async Task<ModelViewModel> GetModelViewModelAsync(Guid appModuleId)
        {
            var model = await _modelRepository.GetAsync(appModuleId);
            var properties = await _modelPropertyRepository.GetsAsync(appModuleId, "ViewOrder");

            return HybridMapper.MapWithChildren<ModelInfo, ModelViewModel, ModelPropertyInfo, ModelPropertyViewModel>(
                source: model,
                children: properties,
                assignChildren: (parent, childs) => parent.Properties = childs
            );
        }

        public async Task<Guid> CreateModelAsync(ModelViewModel model, string relativePath, string basePath)
        {
            var scenarioName = await _scenarioRepository.GetScenarioNameAsync(model.ScenarioId);
            var properties = HybridMapper.MapCollection<ModelPropertyViewModel, PropertyDefinition>(model.Properties);
            var request = new BuildTypeRequest()
            {
                ScenarioName = scenarioName,
                RelativePath = relativePath,
                BasePath = basePath,
                ModelName = model.ModelName,
                Version = "01.00.00",
                Properties = properties.Cast<IPropertyDefinition>().ToList()
            };
            var type = await _buildTypeRunner.RunAsync(request);
            model.TypeRelativePath = type.RelativePath;
            model.TypeFullName = type.TypeFullName;

            var objModelInfo = HybridMapper.Map<ModelViewModel, ModelInfo>(model);
            var modelProperties = HybridMapper.MapCollection<ModelPropertyViewModel, ModelPropertyInfo>(model.Properties);

            _unitOfWork.BeginTransaction();

            try
            {
                if (objModelInfo.Id == Guid.Empty)
                {
                    objModelInfo.Id = await _modelRepository.AddAsync(objModelInfo);
                }
                else
                {
                    await _modelRepository.UpdateAsync(objModelInfo);

                    //Delete old ModelProperties
                    await _modelPropertyRepository.DeletesAsync(objModelInfo.Id);
                }

                //Add new ActionParams
                await _modelPropertyRepository.BulkInsertAsync(modelProperties.Select(m => { m.ModelId = objModelInfo.Id; return m; }).ToList());

                _unitOfWork.Commit();
            }
            catch (Exception ex)
            {
                _unitOfWork.Rollback();
                throw ex;
            }

            return objModelInfo.Id;
        }

        public async Task UpdateAppMopdelGroupAsync(Guid? groupId, Guid modelId)
        {
            await _modelRepository.UpdateGroupAsync(groupId, modelId);
        }

        public async Task<bool> DeleteModelAsync(Guid modelId)
        {
            _unitOfWork.BeginTransaction();

            try
            {
                var result = await _modelRepository.DeleteAsync(modelId);
                _unitOfWork.Commit();
                return result;
            }
            catch (Exception ex)
            {
                _unitOfWork.Rollback();
                throw ex;
            }
        }

        #region Import Export

        public async Task<ExportResponse> ExportAsync(ExportContext context)
        {
            switch (context.Scope)
            {
                case ImportExportScope.ScenarioFullComponents:
                    var items = await GetModelsAndPropertiesAsync(context.Get<Guid>("ScenarioId"));

                    return new ExportResponse()
                    {
                        Result = items,
                        IsSuccess = true
                    };
                default:
                    return null;
            }
        }

        public async Task<ImportResponse> ImportAsync(string json, ImportContext context)
        {
            var items = JsonConvert.DeserializeObject<List<object>>(json);
            var models = JsonConvert.DeserializeObject<IReadOnlyList<ModelInfo>>(items[0].ToString());
            var modelsProperties = JsonConvert.DeserializeObject<IReadOnlyList<ModelPropertyInfo>>(items[1].ToString());

            if (context.Scope == ImportExportScope.ScenarioFullComponents)
            {
                await BulkInsertModelsAndPropertiesAsync(models, modelsProperties);

                var basePath = context.Get<string>("BasePath");
                var scenarioName = context.Get<string>("ScenarioName");

                foreach (var model in models)
                {
                    var props = modelsProperties.Where(p => p.ModelId == model.Id);
                    var properties = HybridMapper.MapCollection<ModelPropertyInfo, PropertyDefinition>(props);
                    var request = new BuildTypeRequest()
                    {
                        ScenarioName = scenarioName,
                        BasePath = basePath,
                        ModelName = model.ModelName,
                        Version = "01.00.00",
                        Properties = properties.Cast<IPropertyDefinition>().ToList()
                    };

                    await _buildTypeRunner.RunAsync(request);
                }
            }

            return new ImportResponse()
            {
                IsSuccess = true
            };
        }

        private async Task<object> GetModelsAndPropertiesAsync(Guid scenarioId)
        {
            var models = await _modelRepository.GetsAsync(scenarioId);
            var modelsProperties = new List<ModelPropertyInfo>();

            foreach (var model in models)
            {
                modelsProperties.AddRange(await _modelPropertyRepository.GetsAsync(model.Id));
            }

            return new List<object>() { models, modelsProperties };
        }

        private async Task BulkInsertModelsAndPropertiesAsync(IReadOnlyList<ModelInfo> models, IReadOnlyList<ModelPropertyInfo> modelsProperties)
        {
            await _modelRepository.BulkInsertAsync(models);
            await _modelPropertyRepository.BulkInsertAsync(modelsProperties);
        }

        #endregion
    }
}
