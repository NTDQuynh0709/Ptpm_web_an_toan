'use strict';

// Ứng dụng Express chính – Quỳnh phụ trách. Xem GIAO_VIEC.md mục 1.

const express = require('express');

const app = express();

// TODO: app.set('trust proxy', 1) – để req.ip là IP thật khi chạy sau Nginx
// TODO: express.json() và express.urlencoded({ extended: false })
// TODO: express-session, secret lấy từ process.env.SESSION_SECRET
// TODO: gắn router /vulnerable  (routes/vulnerable.js)
// TODO: gắn router /secure      (routes/secure.js của Linh – xem cuối GIAO_VIEC.md)
// TODO: phục vụ các trang trong views/

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`SecureLogin chạy tại http://localhost:${PORT}`);
});
