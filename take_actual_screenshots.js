const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT_DIR = path.join(__dirname, 'docs', 'screenshots', 'actual');
const ARTIFACT_DIR = 'C:\\Users\\basav\\.gemini\\antigravity\\brain\\4fefeebf-c1ad-4f44-80f0-4dce7c3f86c8\\screenshots';

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}
if (!fs.existsSync(ARTIFACT_DIR)) {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
}

// Start mock server in background
const serverProc = spawn('node', ['capture_server.js'], { stdio: 'inherit' });

// Wait 2 seconds for server to boot
setTimeout(() => {
  const screens = [
    { name: '01_discovery_screen.png', url: 'http://localhost:3000/#/' },
    { name: '02_login_screen.png', url: 'http://localhost:3000/#/login' },
    { name: '03_order_history_screen.png', url: 'http://localhost:3000/#/orders' },
    { name: '04_cart_screen.png', url: 'http://localhost:3000/#/cart' },
    { name: '05_checkout_screen.png', url: 'http://localhost:3000/#/checkout' }
  ];

  for (const s of screens) {
    const outPath = path.join(OUT_DIR, s.name);
    console.log(`Capturing actual screenshot: ${s.name} from ${s.url}...`);
    try {
      execSync(`"${CHROME_PATH}" --headless=new --no-sandbox --disable-gpu --window-size=412,915 --virtual-time-budget=9000 --screenshot="${outPath}" "${s.url}"`, { timeout: 25000 });
      console.log(`Saved: ${outPath} (${fs.statSync(outPath).size} bytes)`);

      // Copy to artifact directory
      const artifactPath = path.join(ARTIFACT_DIR, s.name);
      fs.copyFileSync(outPath, artifactPath);
    } catch (err) {
      console.error(`Failed to capture ${s.name}: ${err.message}`);
    }
  }

  // Kill server process
  serverProc.kill();
  process.exit(0);
}, 2000);

