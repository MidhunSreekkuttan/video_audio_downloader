import type { NextConfig } from 'next';
const config: NextConfig = {
  outputFileTracingIncludes: {
    '/api/inspect': ['./scripts/*.py', './vercel-backend/*.py'],
    '/api/download': ['./scripts/*.py', './vercel-backend/*.py'],
  },
};
export default config;
