import { spawnSync } from 'node:child_process'
import { globSync } from 'node:fs'

for (const file of globSync('{src,test}/**/*.js')) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
