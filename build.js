const esbuild = require('esbuild');
const path = require('path');

const rootDir = __dirname;
const asBuildPath = (relativePath) => `./${relativePath.replace(/\\/g, '/')}`;

const baseConfig = {
    absWorkingDir: rootDir,
    bundle: true,
    platform: 'browser',
    format: 'esm',
    loader: { '.js': 'jsx' },
    sourcemap: true,
    external: ['electron'],
    define: {
        'process.env.NODE_ENV': `"${process.env.NODE_ENV || 'development'}"`,
    },
};

function buildWindowsPointer() {
    if (process.platform !== 'win32') return;
    const compiler = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
    const output = path.join(rootDir, 'public', 'build', 'GlassPointer.exe');
    const source = path.join(rootDir, 'native', 'windows', 'GlassPointer.cs');
    const fs = require('node:fs');
    fs.mkdirSync(path.dirname(output), { recursive: true });
    if (fs.existsSync(output) && fs.statSync(output).mtimeMs >= Math.max(fs.statSync(source).mtimeMs, fs.statSync(__filename).mtimeMs)) return;
    require('node:child_process').execFileSync(compiler, [
        '/nologo', '/target:exe', '/platform:x64', '/optimize+', '/reference:Accessibility.dll', '/out:' + output, source,
    ], { windowsHide: true, stdio: 'inherit' });
}

const entryPoints = [
    { in: 'src/ui/app/HeaderController.js', out: 'public/build/header' },
    { in: 'src/ui/app/PickleGlassApp.js', out: 'public/build/content' },
];

async function build() {
    try {
        console.log('Building renderer process code...');
        await Promise.all(entryPoints.map(point => esbuild.build({
            ...baseConfig,
            entryPoints: [asBuildPath(point.in)],
            outfile: asBuildPath(`${point.out}.js`),
        })));
        console.log('✅ Renderer builds successful!');
    } catch (e) {
        console.error('Renderer build failed:', e);
        process.exit(1);
    }
}

async function watch() {
    try {
        const contexts = await Promise.all(entryPoints.map(point => esbuild.context({
            ...baseConfig,
            entryPoints: [asBuildPath(point.in)],
            outfile: asBuildPath(`${point.out}.js`),
        })));
        
        console.log('Watching for changes...');
        await Promise.all(contexts.map(context => context.watch()));

    } catch (e) {
        console.error('Watch mode failed:', e);
        process.exit(1);
    }
}

buildWindowsPointer();

if (process.argv.includes('--watch')) {
    watch();
} else {
    build();
} 
