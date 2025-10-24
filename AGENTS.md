# AGENTS.md - CRM Heart Project Guide

## Project Documentation
All project documentation is located in the following files:
- #autentique_api_rag.md - Authentication API documentation
- #Evolution API v2 – API Reference RAG.md - Evolution API reference
- #Supabase Storage — Guia Completo.md - Complete Supabase Storage guide
- #Supabase Database Guide.md - Supabase Database documentation
- #Supabase Auth – visão geral prática.md - Practical Supabase Auth overview
- #Supabase Edge Functions – visão geral .md - Supabase Edge Functions overview

## Environment Setup
- Project credentials are located at `/Users/wolfgangpitta/Desktop/CRM_Heart/.env`
- The system must obtain these credentials to access the project correctly
- Always check environment variables before starting any task

## Task Management
- **IMPORTANT**: Before starting any task, check `/Users/wolfgangpitta/Desktop/CRM_Heart/.kiro/specs/crm-heart-etapa-02/tasks.md`
- Mark tasks as completed when they are finished
- Keep track of progress in the tasks file

## Dev Environment Tips
- Use `pnpm dlx turbo run where <project_name>` to jump to a package instead of scanning with `ls`
- Run `pnpm install --filter <project_name>` to add the package to your workspace so Vite, ESLint, and TypeScript can see it
- Use `pnpm create vite@latest <project_name> -- --template react-ts` to spin up a new React + Vite package with TypeScript checks ready
- Check the name field inside each package's package.json to confirm the right name—skip the top-level one

## Testing Instructions
- Find the CI plan in the .github/workflows folder
- Run `pnpm turbo run test --filter <project_name>` to run every check defined for that package
- From the package root you can just call `pnpm test`. The commit should pass all tests before you merge
- To focus on one step, add the Vitest pattern: `pnpm vitest run -t "<test name>"`
- Fix any test or type errors until the whole suite is green
- After moving files or changing imports, run `pnpm lint --filter <project_name>` to be sure ESLint and TypeScript rules still pass
- Add or update tests for the code you change, even if nobody asked

## PR Instructions
- Title format: [<project_name>] <Title>
- Always run `pnpm lint` and `pnpm test` before committing

## Project Workflow
1. Check task status in `/Users/wolfgangpitta/Desktop/CRM_Heart/.kiro/specs/crm-heart-etapa-02/tasks.md`
2. Review relevant documentation from the docs_projeto folder
3. Verify environment credentials are accessible
4. Execute the task following best practices
5. Update task status as completed
6. Run tests and linting before finalizing

## Supabase
1. Every project that's involve supabase you have all rights to access, modify, and manage the database and storage. you can use the "MCP Supabase" and the "Supabase CLI" in the project: "esjkdlviakjdlfephipp" the password is: "XfpQ1yZfpfwNvht"