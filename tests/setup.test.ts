/**
 * Tests for verifying project setup and structure
 * These tests ensure all necessary directories, files, and dependencies are properly configured
 */

import * as fs from 'fs';
import * as path from 'path';

// Helper to check if a path exists
const pathExists = (relativePath: string): boolean => {
  const fullPath = path.join(process.cwd(), relativePath);
  return fs.existsSync(fullPath);
};

describe('Project Architecture & Setup', () => {
  describe('Directory Structure', () => {
    // Test that all required directories exist
    const requiredDirectories = [
      'src',
      'src/server',
      'src/server/auth',
      'src/server/resources',
      'src/server/tools',
      'src/server/transports',
      'src/server/utils',
      'examples',
      'tests',
      'tests/unit',
      'tests/integration',
      'tests/fixtures',
      'docs'
    ];

    test.each(requiredDirectories)('directory %s should exist', (dir) => {
      expect(pathExists(dir)).toBe(true);
    });
  });

  describe('Configuration Files', () => {
    test('package.json should exist and be valid JSON', () => {
      expect(pathExists('package.json')).toBe(true);
      const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
      expect(packageJson.name).toBe('mcp-mercury');
      expect(packageJson.version).toBeDefined();
    });

    test('tsconfig.json should exist and be valid', () => {
      expect(pathExists('tsconfig.json')).toBe(true);
      const tsConfig = JSON.parse(fs.readFileSync('tsconfig.json', 'utf-8'));
      expect(tsConfig.compilerOptions).toBeDefined();
      expect(tsConfig.compilerOptions.target).toBeDefined();
      expect(tsConfig.compilerOptions.module).toBeDefined();
    });

    test('.gitignore should exist and include necessary exclusions', () => {
      expect(pathExists('.gitignore')).toBe(true);
      const gitignore = fs.readFileSync('.gitignore', 'utf-8');
      expect(gitignore).toContain('node_modules');
      expect(gitignore).toContain('.env');
      expect(gitignore).toContain('dist');
    });
  });

  describe('Dependencies', () => {
    let packageJson: any;

    beforeAll(() => {
      packageJson = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
    });

    test('should have all required production dependencies', () => {
      const requiredDeps = [
        '@modelcontextprotocol/sdk',
        'zod',
        'axios',
        'express',
        'cors',
        'dotenv',
        'uuid'
      ];

      requiredDeps.forEach(dep => {
        expect(packageJson.dependencies).toHaveProperty(dep);
        // Verify versions are pinned (no ^ or ~)
        const version = packageJson.dependencies[dep];
        expect(version).not.toMatch(/[\^~]/);
      });
    });

    test('should have all required dev dependencies', () => {
      const requiredDevDeps = [
        '@types/node',
        '@types/express',
        '@types/uuid',
        '@types/cors',
        'typescript',
        'jest',
        '@types/jest',
        'ts-jest',
        'supertest',
        '@types/supertest',
        'tsx'
      ];

      requiredDevDeps.forEach(dep => {
        expect(packageJson.devDependencies).toHaveProperty(dep);
        // Verify versions are pinned
        const version = packageJson.devDependencies[dep];
        expect(version).not.toMatch(/[\^~]/);
      });
    });

    test('should have proper scripts configured', () => {
      expect(packageJson.scripts).toBeDefined();
      expect(packageJson.scripts.test).toBeDefined();
      expect(packageJson.scripts.build).toBeDefined();
      expect(packageJson.scripts.dev).toBeDefined();
      expect(packageJson.scripts.start).toBeDefined();
      expect(packageJson.scripts.lint).toBeDefined();
    });
  });

  describe('Module Imports', () => {
    test('should have MCP SDK installed', () => {
      const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
      expect(packageJson.dependencies).toHaveProperty('@modelcontextprotocol/sdk');
      
      // Verify the module exists in node_modules
      expect(pathExists('node_modules/@modelcontextprotocol/sdk')).toBe(true);
    });

    test('should have zod installed', () => {
      const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
      expect(packageJson.dependencies).toHaveProperty('zod');
      
      // Verify the module exists in node_modules
      expect(pathExists('node_modules/zod')).toBe(true);
    });

    test('should have express installed', () => {
      const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
      expect(packageJson.dependencies).toHaveProperty('express');
      
      // Verify the module exists in node_modules
      expect(pathExists('node_modules/express')).toBe(true);
    });
  });

  describe('TypeScript Configuration', () => {
    let tsConfig: any;

    beforeAll(() => {
      tsConfig = JSON.parse(fs.readFileSync('tsconfig.json', 'utf-8'));
    });

    test('should have proper compiler options', () => {
      const { compilerOptions } = tsConfig;
      
      // Essential TypeScript settings for MCP server
      expect(compilerOptions.target).toMatch(/ES2020|ES2021|ES2022|ESNext/i);
      expect(compilerOptions.module).toMatch(/Node16|NodeNext|ESNext/i);
      expect(compilerOptions.strict).toBe(true);
      expect(compilerOptions.esModuleInterop).toBe(true);
      expect(compilerOptions.skipLibCheck).toBe(true);
      expect(compilerOptions.forceConsistentCasingInFileNames).toBe(true);
      expect(compilerOptions.outDir).toBe('./dist');
      expect(compilerOptions.rootDir).toBe('./src');
      expect(compilerOptions.resolveJsonModule).toBe(true);
      expect(compilerOptions.moduleResolution).toMatch(/Node|NodeNext|Bundler/i);
    });

    test('should include proper file patterns', () => {
      expect(tsConfig.include).toContain('src/**/*');
      expect(tsConfig.exclude).toContain('node_modules');
      expect(tsConfig.exclude).toContain('dist');
    });
  });

  describe('Initial Source Files', () => {
    test('should have placeholder source files', () => {
      // Main server file
      expect(pathExists('src/server/mcp-server.ts')).toBe(true);
      
      // Mercury client wrapper
      expect(pathExists('src/server/mercury-client.ts')).toBe(true);
      
      // Essential utility files
      expect(pathExists('src/server/utils/errors.ts')).toBe(true);
      expect(pathExists('src/server/utils/schemas.ts')).toBe(true);
    });
  });

  describe('Jest Configuration', () => {
    test('should have Jest configured for TypeScript', () => {
      const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
      
      // Check for Jest configuration
      if (!packageJson.jest) {
        // If not in package.json, check for jest.config.js or jest.config.mjs
        const hasJestConfig = pathExists('jest.config.js') || 
                             pathExists('jest.config.mjs') || 
                             pathExists('jest.config.ts');
        expect(hasJestConfig).toBe(true);
      } else {
        const jestConfig = packageJson.jest;
        expect(jestConfig.preset).toBe('ts-jest');
        expect(jestConfig.testEnvironment).toBe('node');
      }
    });
  });
});