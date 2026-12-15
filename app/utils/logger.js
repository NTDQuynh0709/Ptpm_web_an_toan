'use strict';

const fs = require('node:fs');
const path = require('node:path');

function write(level, message) {
  // Không biến đổi nội dung message; chỉ chuyển giá trị không phải chuỗi thành chuỗi.
  const content = typeof message === 'string' ? message : String(message);
  const line = `${new Date().toISOString()} ${level} ${content}`;

  console.log(line);

  const logFile = process.env.LOG_FILE || path.join('logs', 'app.log');
  const absolutePath = path.resolve(logFile);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.appendFileSync(absolutePath, `${line}\n`, { encoding: 'utf8' });
}

function info(message) {
  write('INFO', message);
}

function warn(message) {
  write('WARN', message);
}

function error(message) {
  write('ERROR', message);
}

module.exports = { info, warn, error };
