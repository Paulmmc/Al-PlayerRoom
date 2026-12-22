import { cpSync, mkdirSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
mkdirSync(path.join(root, 'dist', 'seed'), { recursive: true })
cpSync(path.join(root, 'src', 'catalog.sql'), path.join(root, 'dist', 'catalog.sql'))
cpSync(path.join(root, 'src', 'auth.sql'), path.join(root, 'dist', 'auth.sql'))
cpSync(path.join(root, 'src', 'schema.sql'), path.join(root, 'dist', 'schema.sql'))
cpSync(path.join(root, 'seed', 'catalog.json'), path.join(root, 'dist', 'seed', 'catalog.json'))
