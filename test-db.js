const Database = require('better-sqlite3');
const db = new Database('test.db');
db.exec('CREATE TABLE IF NOT EXISTS t (id INTEGER)');
console.log('OK - better-sqlite3 hoat dong binh thuong');