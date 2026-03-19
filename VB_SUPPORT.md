# VB Support Technical Documentation

This document describes the VB.NET, VBScript, and VB6 support added to GitNexus.

## Overview

This fork adds comprehensive Visual Basic language support to GitNexus, enabling code intelligence for legacy and modern VB codebases.

## Supported Variants

### VB.NET
- **Extensions**: `.vb`
- **Parser**: `tree-sitter-vb-dotnet`
- **Features**: Full support including imports, types, heritage, and constructors

### VBScript
- **Extensions**: `.vbs`
- **Parser**: `tree-sitter-vb-dotnet` (shared)
- **Features**: File detection and basic symbol extraction

### VB6 (Visual Basic 6)
- **Extensions**: `.frm`, `.bas`, `.cls`
- **Parser**: `tree-sitter-vb-dotnet` (shared)
- **Features**: File detection and basic symbol extraction

## Implementation Details

### Language Configuration

Added to `src/config/supported-languages.ts`:

```typescript
export enum SupportedLanguages {
    // ... existing languages ...
    VBScript = 'vbscript',
    VBNet = 'vbnet',
    VisualBasic = 'visualbasic',
}
```

### Parser Integration

In `src/core/tree-sitter/parser-loader.ts`:

```typescript
// tree-sitter-vb-dotnet is an optionalDependency
let VBDotNet: any = null;
try { VBDotNet = _require('tree-sitter-vb-dotnet'); } catch {}

const languageMap: Record<string, any> = {
    // ... other languages ...
    ...(VBDotNet ? {
        [SupportedLanguages.VBScript]: VBDotNet,
        [SupportedLanguages.VBNet]: VBDotNet,
        [SupportedLanguages.VisualBasic]: VBDotNet,
    } : {}),
};
```

### Import Resolution

VB.NET imports are resolved via `src/core/ingestion/resolvers/vb.ts`:

- Parses `.vbproj` files to extract `RootNamespace`
- Resolves `Imports` statements by stripping root namespace
- Supports both file and directory-style imports

Example:
```vbnet
' In file with RootNamespace = "MyApp"
Imports MyApp.Models.User
' Resolves to: Models/User.vb
```

### Type Extraction

VB.NET type extraction in `src/core/ingestion/type-extractors/vb.ts`:

- **Variable declarations**: `Dim x As Type = ...`
- **Parameters**: `Function foo(x As Type)`
- **For Each loops**: `For Each item In collection`
- **Generic types**: `List(Of T)`, `Dictionary(Of K, V)`
- **Array types**: `T()`
- **Nullable types**: `T?`

### Tree-Sitter Queries

VB.NET queries added to `src/core/ingestion/tree-sitter-queries.ts`:

- Function/method definitions
- Class/module declarations
- Property accessors
- Import statements
- Heritage (Inherits, Implements)

## Package Configuration

### Dependencies

In `package.json`:

```json
{
  "optionalDependencies": {
    "tree-sitter-vb-dotnet": "^0.1.9"
  }
}
```

The parser is marked as optional so installation doesn't fail if native compilation fails.

## Project File Detection

VB.NET projects are detected by scanning for `.vbproj` files:

```typescript
// From src/core/ingestion/language-config.ts
export async function loadVBProjectConfig(repoRoot: string): Promise<VBProjectConfig[]> {
    // Scans up to 5 levels deep
    // Extracts RootNamespace from .vbproj files
}
```

## File Detection

VB files are detected by extension:

| Extension | Language | Variant |
|-----------|----------|---------|
| `.vb` | vbnet | VB.NET |
| `.vbs` | vbscript | VBScript |
| `.frm` | visualbasic | VB6 Form |
| `.bas` | visualbasic | VB6 Module |
| `.cls` | visualbasic | VB6 Class |

## Testing

Test fixtures included in `gitnexus/test/fixtures/lang-resolution/`:

- `vbnet-calls/` - VB.NET call resolution tests
- `vbscript-calls/` - VBScript tests
- `vb6-calls/` - VB6 tests

## Limitations

### Shared Parser

All three variants use the same `tree-sitter-vb-dotnet` parser:

- **Optimized for**: VB.NET syntax
- **VBScript accuracy**: Good for basic constructs, may miss scripting-specific syntax
- **VB6 accuracy**: Limited; VB6 has significant syntax differences from VB.NET

### What's Not Supported

| Feature | VB.NET | VBScript | VB6 |
|---------|--------|----------|-----|
| Late binding resolution | Partial | Limited | Limited |
| COM interop | No | No | No |
| Classic ASP | No | No | N/A |
| VBA (Excel/Access) | N/A | Limited | No |

### Known Issues

1. **VB6 Controls**: Form designer code in `.frm` files may not parse correctly
2. **VBScript WMI/ADSI**: Special objects aren't type-resolved
3. **Option Explicit**: Not enforced in parsing
4. **On Error Resume Next**: Control flow not tracked

## Future Enhancements

Potential improvements:

1. Separate tree-sitter grammar for VB6
2. VBA support (Excel/Access)
3. Classic ASP parsing
4. Better COM interop handling
5. VB.NET project reference resolution

## Contributing

To contribute VB improvements:

1. Add test fixtures to `gitnexus/test/fixtures/lang-resolution/`
2. Update queries in `src/core/ingestion/tree-sitter-queries.ts`
3. Add type extraction logic in `src/core/ingestion/type-extractors/vb.ts`
4. Run tests: `npm test`

## References

- [tree-sitter-vb-dotnet](https://github.com/tree-sitter/tree-sitter-vb-dotnet)
- [VB.NET Language Specification](https://docs.microsoft.com/en-us/dotnet/visual-basic/reference/language-specification/)
- [VBScript Documentation](https://docs.microsoft.com/en-us/previous-versions/windows/internet-explorer/ie-developer/windows-scripting/d1et7k7c(v=vs.84))
