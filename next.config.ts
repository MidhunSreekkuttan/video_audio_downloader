import type { NextConfig } from 'next';
const config: NextConfig = {
  outputFileTracingIncludes: {
    '/api/inspect': ['./scripts/*.py'],
    '/api/download': ['./scripts/*.py'],
  },
};
export default config;
