using System;
using System.Collections.Generic;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Shared.Enums;

namespace NitroSystem.Dnn.BusinessEngine.Abstractions.Studio.ApplicationService.ListItems
{
    public class ModelListItem
    {
        public Guid Id { get; set; }
        public string ModelName { get; set; }
        public int ViewOrder { get; set; }
        public ModelType ModelType { get; set; }
        public IEnumerable<ModelPropertyListItem> Properties { get; set; }
    }
}
