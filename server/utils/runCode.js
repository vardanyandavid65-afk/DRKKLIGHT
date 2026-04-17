const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const TIMEOUT_MS = 10_000;   // 10 seconds max
const MAX_OUTPUT = 50_000;   // 50 KB max output

const RUNNERS = {
  javascript: { cmd: 'node', ext: '.js' },
  python:     { cmd: 'python3', ext: '.py' },
};

/**
 * Execute untrusted code in a child process.
 * Returns { stdout, stderr, code }
 */
function runCode(language, sourceCode) {
  const runner = RUNNERS[language];
  if (!runner) {
    return Promise.resolve({
      stdout: '',
      stderr: `Unsupported language: ${language}`,
      code: 1,
    });
  }

  const tmpFile = path.join(os.tmpdir(), `run_${Date.now()}_${Math.random().toString(36).slice(2)}${runner.ext}`);
  fs.writeFileSync(tmpFile, sourceCode);

  return new Promise((resolve) => {
    const child = execFile(
      runner.cmd,
      [tmpFile],
      { timeout: TIMEOUT_MS, maxBuffer: MAX_OUTPUT },
      (error, stdout, stderr) => {
        fs.unlink(tmpFile, () => {});   // clean up
        resolve({
          stdout: stdout || '',
          stderr: stderr || '',
          code: error ? error.code || 1 : 0,
        });
      }
    );
  });
}

module.exports = runCode;
