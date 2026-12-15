'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('logger ghi đúng định dạng WARN vào file và giữ nguyên message', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'logger-test-'));
  const logFile = path.join(tempDir, 'nested', 'test.log');
  const oldLogFile = process.env.LOG_FILE;
  const oldConsoleLog = console.log;
  const printed = [];

  try {
    process.env.LOG_FILE = logFile;
    console.log = (line) => printed.push(line);

    // Xóa cache để module đọc cấu hình môi trường trong lần gọi này.
    const loggerPath = require.resolve('../utils/logger');
    delete require.cache[loggerPath];
    const logger = require('../utils/logger');

    const message = 'LOGIN_FAILED ip=1.2.3.4 user=a';
    logger.warn(message);

    const lines = fs.readFileSync(logFile, 'utf8').trimEnd().split('\n');
    assert.equal(lines.length, 1);
    assert.match(
      lines[0],
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z WARN LOGIN_FAILED ip=1\.2\.3\.4 user=a$/
    );
    assert.equal(printed.length, 1);
    assert.equal(printed[0], lines[0]);
  } finally {
    console.log = oldConsoleLog;
    if (oldLogFile === undefined) delete process.env.LOG_FILE;
    else process.env.LOG_FILE = oldLogFile;
    const loggerPath = require.resolve('../utils/logger');
    delete require.cache[loggerPath];
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
