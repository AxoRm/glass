const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const esbuild = require('esbuild');

for (const base of ['src', 'scripts', 'tests', 'browser-extension', 'pickleglass_web/backend_node']) {
    for (const file of fs.readdirSync(base, { recursive: true })) {
        if (!file.endsWith('.js') || file.endsWith('.min.js') || file.includes('node_modules')) continue;
        const sourcefile = path.join(base, file);
        esbuild.transformSync(fs.readFileSync(sourcefile, 'utf8'), { sourcefile });
    }
}
const result = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit'], {
    cwd: 'pickleglass_web',
    stdio: 'inherit',
});
process.exitCode = result.status ?? 1;
