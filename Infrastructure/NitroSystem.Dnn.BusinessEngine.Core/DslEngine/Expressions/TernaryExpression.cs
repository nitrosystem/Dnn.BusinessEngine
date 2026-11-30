using NitroSystem.Dnn.BusinessEngine.Core.ExpressionEngine.Base;

namespace NitroSystem.Dnn.BusinessEngine.Core.DslEngine.Expressions
{
    public sealed class TernaryExpression : ExpressionBase
    {
        public ExpressionBase Condition { get; set; }
        public ExpressionBase WhenTrue { get; set; }
        public ExpressionBase WhenFalse { get; set; }
    }
}
