using System;
using System.Web.Caching;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Core.Attributes;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Shared.Contracts;

namespace NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Entities.Tables.Model
{
    [Table("BusinessEngine_ModelProperties")]
    [Cacheable("BE_Models_Properties_", CacheItemPriority.Default, 20)]
    [Scope("ModelId")]
    public class ModelPropertyInfo : IEntity
    {
        public Guid Id { get; set; }
        public Guid ModelId { get; set; }
        public string PropertyName { get; set; }
        public string PropertyType { get; set; }
        public string Settings { get; set; }
        public int ViewOrder { get; set; }
    }
}