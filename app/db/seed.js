'use strict';

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const {
    findUserByUsername,
    createUser,
    findVulnUserByUsername,
    createVulnUser
} = require('./index');

async function seed() {
    // Đọc mật khẩu ở dòng 800 của wordlist
    const wordlistPath = path.join(
        __dirname,
        '..',
        '..',
        'attack',
        'wordlists',
        'sample-1000.txt'
    );

    if (!fs.existsSync(wordlistPath)) {
        throw new Error('Không tìm thấy file sample-1000.txt');
    }

    const lines = fs.readFileSync(wordlistPath, 'utf8')
        .split(/\r?\n/);

    // Dòng 800 (mảng bắt đầu từ index 0 nên lấy index 799)
    const password = lines[799]?.trim();

    if (!password) {
        throw new Error('Không tìm thấy mật khẩu tại dòng 800');
    }

    const username = 'admin';

    // 1. Tạo tài khoản trong bảng users (SECURE)
    const existingUser = await findUserByUsername(username);

    if (!existingUser) {
        const passwordHash = await bcrypt.hash(password, 12);

        await createUser({
            username,
            passwordHash
        });

        console.log('[SECURE] Đã tạo tài khoản admin');
    } else {
        console.log('[SECURE] Tài khoản admin đã tồn tại');
    }

    // 2. Tạo tài khoản trong bảng users_vuln
    const existingVulnUser = await findVulnUserByUsername(username);

    if (!existingVulnUser) {
        await createVulnUser({
            username,
            password
        });

        console.log('[VULNERABLE] Đã tạo tài khoản admin');
    } else {
        console.log('[VULNERABLE] Tài khoản admin đã tồn tại');
    }

    console.log('Seed hoàn tất!');
}

seed().catch(error => {
    console.error('Seed thất bại:', error.message);
    process.exitCode = 1;
});
