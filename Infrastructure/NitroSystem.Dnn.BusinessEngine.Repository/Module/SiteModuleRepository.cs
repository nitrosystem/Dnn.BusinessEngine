using System;
using System.Threading.Tasks;
using System.Collections.Generic;
using NitroSystem.Dnn.BusinessEngine.Abstractions.ORM.Contracts;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Contracts.Module;
using NitroSystem.Dnn.BusinessEngine.Abstractions.Repository.Entities.Tables.Module;

namespace NitroSystem.Dnn.BusinessEngine.Repository.Module
{
    public class SiteModuleRepository: ISiteModuleRepository
    {
        private readonly ISql _sql;

        public SiteModuleRepository(ISql sql)
        {
            _sql = sql;
        }

        public async Task<Guid> AddAsync(SiteModuleInfo objSiteModuleInfo)
        {
            return await _sql.InsertAsync<SiteModuleInfo>(objSiteModuleInfo);
        }

        public async Task<SiteModuleInfo> GetAsync(Guid id)
        {
            return await _sql.GetAsync<SiteModuleInfo>(id);
        }

        public async Task<IReadOnlyList<SiteModuleInfo>> GetsAsync(Guid moduleId, params string[] columns)
        {
            return await _sql.GetByScopeAsync<SiteModuleInfo>(moduleId, columns);
        }

        public async Task<bool> UpdateAsync(SiteModuleInfo objSiteModuleInfo, params string[] columns)
        {
            return await _sql.UpdateAsync<SiteModuleInfo>(objSiteModuleInfo, columns);
        }

        public async Task<bool> DeleteAsync(Guid id)
        {
            return await _sql.DeleteAsync<SiteModuleInfo>(id);
        }
    }
}
