namespace NitroSystem.Dnn.BusinessEngine.Core.DslEngine.Enums
{
    public enum TokenType
    {
        Identifier,
        Number,
        String,
        Boolean,
        Null,

        If,
        Else,

        Equals,
        DoubleEquals,
        NotEquals,
        Not,         
        And,
        Or,

        Bigger,
        BiggerThenEquals,
        Smaller,
        SmallerThenEquals,

        Add,
        Subtract,
        Multiply,
        Divide,

        Dot,
        Comma,
        OpenParen,
        CloseParen,

        EndOfFile,

        Modulo,        
        Question,      
        NullCoalesce,  
        Colon,         

        OpenBrace,     
        CloseBrace,    
        Semicolon,     
    }
}
