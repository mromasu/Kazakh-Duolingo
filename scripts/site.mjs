// Copies the finished single-file app to the repository root, where GitHub Pages serves it from.
import { cpSync, writeFileSync } from 'node:fs'
cpSync('dist-single', '.', { recursive: true })
writeFileSync('.nojekyll', '')
