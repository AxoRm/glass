const path = require('node:path');
const { execFileSync } = require('node:child_process');

module.exports = async ({ electronPlatformName, appOutDir, packager }) => {
    if (electronPlatformName !== 'darwin') return;
    const bundle = path.join(appOutDir, packager.appInfo.productFilename + '.app');
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', '--entitlements', path.resolve('entitlements.plist'), bundle], {
        stdio: 'inherit',
    });
    execFileSync('codesign', ['--verify', '--deep', '--strict', bundle], { stdio: 'inherit' });
};
