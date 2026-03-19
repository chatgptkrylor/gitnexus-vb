# GitNexus VB Support Fork — Installation Guide

This guide covers how to install and use the GitNexus fork with VB.NET, VBScript, and VB6 support.

## Table of Contents

1. [Install from Git](#install-from-git)
2. [Build from Source](#build-from-source)
3. [Quick Start](#quick-start)
4. [Using with AI Agents](#using-with-ai-agents)

---

## Install from Git

You can install this fork directly from GitHub (or any Git host):

```bash
# Install globally from your fork
npm install -g git+https://github.com/YOUR_USERNAME/gitnexus-vb-fork.git

# Or install in a project
npm install --save-dev git+https://github.com/YOUR_USERNAME/gitnexus-vb-fork.git
```

### Using a specific branch or tag

```bash
npm install -g git+https://github.com/YOUR_USERNAME/gitnexus-vb-fork.git#main
npm install -g git+https://github.com/YOUR_USERNAME/gitnexus-vb-fork.git#v1.4.6-vb
```

### Using SSH

```bash
npm install -g git+ssh://git@github.com:YOUR_USERNAME/gitnexus-vb-fork.git
```

---

## Build from Source

If you want to build locally:

```bash
# Clone the repository
git clone https://github.com/YOUR_USERNAME/gitnexus-vb-fork.git
cd gitnexus-vb-fork/gitnexus

# Install dependencies
npm install

# Build TypeScript
npm run build

# Link globally for testing
npm link

# Or pack for distribution
npm pack
```

### Post-Install Steps

The VB.NET parser is an optional dependency. To ensure it's installed:

```bash
cd gitnexus
npm install tree-sitter-vb-dotnet
```

---

## Quick Start

### 1. Index a VB.NET Project

```bash
# Navigate to your VB.NET project
cd /path/to/your/vbnet-project

# Index the codebase
gitnexus analyze

# Or with verbose output to see VB file detection
gitnexus analyze --verbose
```

### 2. Check Status

```bash
gitnexus status
```

Output will show indexed files including `.vb`, `.vbs`, `.frm`, `.bas`, `.cls` files.

### 3. Start MCP Server

```bash
gitnexus mcp
```

Your AI agent now has access to VB code intelligence!

---

## Using with AI Agents

### Claude Code

```bash
# Add this fork as MCP server
claude mcp add gitnexus-vb -- npm exec -y gitnexus@git+https://github.com/YOUR_USERNAME/gitnexus-vb-fork.git mcp
```

### Cursor

Add to `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "gitnexus-vb": {
      "command": "npx",
      "args": ["-y", "gitnexus@git+https://github.com/YOUR_USERNAME/gitnexus-vb-fork.git", "mcp"]
    }
  }
}
```

### OpenCode

Add to `~/.config/opencode/config.json`:

```json
{
  "mcp": {
    "gitnexus-vb": {
      "command": "npx",
      "args": ["-y", "gitnexus@git+https://github.com/YOUR_USERNAME/gitnexus-vb-fork.git", "mcp"]
    }
  }
}
```

### Codex

Add to `~/.codex/config.toml`:

```toml
[mcp_servers.gitnexus-vb]
command = "npx"
args = ["-y", "gitnexus@git+https://github.com/YOUR_USERNAME/gitnexus-vb-fork.git", "mcp"]
```

---

## Testing VB Support

To verify VB support is working:

```bash
# Create a test VB.NET file
cat > Test.vb << 'EOF'
Public Class User
    Public Property Name As String
    Public Property Email As String
End Class

Public Class UserService
    Public Function GetUser(id As Integer) As User
        Return New User()
    End Function
End Class
EOF

# Create a minimal vbproj
cat > Test.vbproj << 'EOF'
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <RootNamespace>TestProject</RootNamespace>
  </PropertyGroup>
</Project>
EOF

# Initialize git and analyze
git init
git add .
gitnexus analyze --verbose

# Query for VB symbols
gitnexus tool query "UserService"
```

---

## Troubleshooting

### VB files not being indexed

1. Check that `tree-sitter-vb-dotnet` is installed:
   ```bash
   cd gitnexus
   npm ls tree-sitter-vb-dotnet
   ```

2. Run with verbose flag to see skipped files:
   ```bash
   gitnexus analyze --verbose
   ```

### Parser errors on VB6/VBScript

These variants use the VB.NET parser which may not handle all legacy syntax. If you encounter issues:

- For VB6: Consider converting to VB.NET syntax where possible
- For VBScript: File detection works but full parsing may be limited

---

## Next Steps

- [ ] Publish your fork to npm (optional)
- [ ] Submit PR to upstream GitNexus (if desired)
- [ ] Customize for your specific VB codebase needs

See [VB_SUPPORT.md](./VB_SUPPORT.md) for technical details about the VB implementation.
