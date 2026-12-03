using System;
using System.Threading.Tasks;
using System.Collections.Generic;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Entities.Tables.Module;

namespace NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Contracts.Module
{
    public interface ISiteModuleRepository
    {
        Task<Guid> AddAsync(SiteModuleInfo objSiteModuleInfo);

        Task<SiteModuleInfo> GetAsync(Guid id);
        Task<IReadOnlyList<SiteModuleInfo>> GetsAsync(Guid scenarioId, params string[] columns);

        Task<bool> UpdateAsync(SiteModuleInfo objSiteModuleInfo, params string[] columns);

        Task<bool> DeleteAsync(Guid id);
    }
}
