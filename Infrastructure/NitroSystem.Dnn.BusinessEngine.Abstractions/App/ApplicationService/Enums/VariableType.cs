namespace NitroSystem.Dnn.BusinessEngine.Abstractions.App.ApplicationService.Enums
{
    public enum VariableType
    {
        String,
        Int,
        Long,
        Decimal,
        Float,
        Double,
        Boolean,
        DateTime,
        Guid,

        Model,
        Object,

        ModelList,

        Unknown               // Optional for uninitialized states
    }
}
