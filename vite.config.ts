import {defineConfig} from 'vitest/config'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'

function employeeExecution():Plugin {
  return {
    name:'vision-employee-execution',
    async configureServer(server) {
      const {executionHTTP}=await import('./server/http.ts')
      const api=executionHTTP()
      server.middlewares.use(api.handle)
      server.httpServer?.once('close',()=>api.service.shutdown())
    },
    async configurePreviewServer(server) {
      const {executionHTTP}=await import('./server/http.ts')
      const api=executionHTTP()
      server.middlewares.use(api.handle)
      server.httpServer.once('close',()=>api.service.shutdown())
    },
  }
}

export default defineConfig(({mode})=>({
  plugins:[react(),...(mode==='employee'?[employeeExecution()]:[])],
  server:{watch:{ignored:['**/.vision-local/**']},fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/.vision-local/**','**/*.sqlite*','**/*.db*']}},
  test:{include:['tests/**/*.test.ts']},
}))
