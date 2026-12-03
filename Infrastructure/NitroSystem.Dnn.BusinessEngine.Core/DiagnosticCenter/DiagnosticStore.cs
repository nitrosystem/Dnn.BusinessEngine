using Newtonsoft.Json;
using NitroSystem.Dnn.BusinessEngine.Abstractions.ORM.Contracts;
using NitroSystem.Dnn.BusinessEngine.Core.DiagnosticCenter.Contracts;
using NitroSystem.Dnn.BusinessEngine.Core.DiagnosticCenter.Models;
using System;
using System.Collections.Generic;
using System.Data;
using System.Data.SqlClient;
using System.Threading.Tasks;

namespace NitroSystem.Dnn.BusinessEngine.Core.DiagnosticCenter
{
    public class DiagnosticStore : IDiagnosticStore
    {
        private readonly ISql _sql;

        public DiagnosticStore(ISql sql)
        {
            _sql = sql;
        }

        public IReadOnlyList<DiagnosticEntry> Query(DiagnosticQuery query)
        {
            throw new NotImplementedException();
        }

        public async Task Save(DiagnosticEntry entry)
        {
            // save in BusinessEngine_DiagnosticEntries table in db 
        }
    }
}
