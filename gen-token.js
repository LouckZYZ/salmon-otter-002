const jwt = require('jsonwebtoken');
console.log(jwt.sign({ userId: 'test-user-001' }, 'zhixing-quant-jwt-secret-2026-super-secure-key', { expiresIn: '1h' }));
