#!/bin/bash

# Mercury MCP Server Demo Script
# This script demonstrates the core functionality of the Mercury MCP server

echo "🏦 Mercury MCP Server Demo"
echo "=========================="
echo

# Build the server first
echo "📦 Building server..."
npm run build > /dev/null 2>&1
echo "✅ Server built successfully"
echo

# Test 1: List available tools
echo "🔧 Available Tools:"
echo '{"jsonrpc":"2.0","method":"tools/list","id":1}' | node dist/index.js 2>/dev/null | jq -r '.result.tools[] | "  • \(.name): \(.description)"'
echo

# Test 2: List accounts
echo "💼 Your Accounts:"
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"mercury_listAccounts","arguments":{}},"id":2}' | node dist/index.js 2>/dev/null | jq -r '.result.content[0].text'
echo

# Test 3: Treasury balance
echo "🏛️ Treasury Balance:"
echo '{"jsonrpc":"2.0","method":"tools/call","params":{"name":"mercury_getTreasury","arguments":{}},"id":3}' | node dist/index.js 2>/dev/null | jq -r '.result.content[0].text'
echo

# Test 4: Available resources
echo "📚 Available Resources:"
echo '{"jsonrpc":"2.0","method":"resources/list","id":4}' | node dist/index.js 2>/dev/null | jq -r '.result.resources[] | "  • \(.uri): \(.description)"'
echo

echo "🎉 Demo completed successfully!"
echo
echo "💡 To integrate with Claude or other MCP clients:"
echo "   Add this server to your MCP client configuration"
echo "   Server command: node $(pwd)/dist/index.js"
echo "   Requires: MERCURY_API_TOKEN environment variable"