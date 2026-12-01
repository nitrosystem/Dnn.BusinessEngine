using System.Collections.Generic;
using Newtonsoft.Json;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Shared.Enums;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Entities.Tables.Model;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Studio.ApplicationService.ListItems;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Studio.ApplicationService.ViewModels.Model;
using NitroSystem.Dnn.BusinessEngine.Shared.Mapper;
using NitroSystem.Dnn.BusinessEngine.Shared.Utils;
using NitroSystem.Dnn.BusinessEngine.Core.Reflection.TypeGeneration.Models;

namespace NitroSystem.Dnn.BusinessEngine.Studio.ApplicationService.Model
{
    public static class ModelMappingProfile
    {
        public static void Register()
        {
            #region Model

            HybridMapper.AfterMap<ModelInfo, ModelViewModel>(
                (src, dest) => dest.ModelType = (ModelType)src.ModelType);

            HybridMapper.AfterMap<ModelInfo, ModelViewModel>(
                (src, dest) => dest.Settings = ReflectionUtil.TryJsonCasting<Dictionary<string, object>>(src.Settings, true));

            HybridMapper.AfterMap<ModelViewModel, ModelInfo>(
                (src, dest) => dest.ModelType = (int)src.ModelType);

            HybridMapper.AfterMap<ModelViewModel, ModelInfo>(
                    (src, dest) => dest.Settings = JsonConvert.SerializeObject(src.Settings));

            HybridMapper.AfterMap<ModelInfo, ModelListItem>(
                (src, dest) => dest.ModelType = (ModelType)src.ModelType);

            #endregion

            #region Model Properties

            HybridMapper.AfterMap<ModelPropertyInfo, ModelPropertyViewModel>(
                (src, dest) => dest.Settings = ReflectionUtil.TryJsonCasting<Dictionary<string, object>>(src.Settings, true));

            HybridMapper.AfterMap<ModelPropertyViewModel, ModelPropertyInfo>(
                    (src, dest) => dest.Settings = JsonConvert.SerializeObject(src.Settings));

            HybridMapper.AfterMap<ModelPropertyInfo, PropertyDefinition>(
                (src, dest) => dest.Name = src.PropertyName);

            HybridMapper.AfterMap<ModelPropertyInfo, PropertyDefinition>(
                (src, dest) => dest.ClrType = src.PropertyType);

            HybridMapper.AfterMap<ModelPropertyViewModel, PropertyDefinition>(
                (src, dest) => dest.Name = src.PropertyName);

            HybridMapper.AfterMap<ModelPropertyViewModel, PropertyDefinition>(
                (src, dest) => dest.ClrType = src.PropertyType);

            #endregion
        }
    }
}
