const crypto = require("node:crypto");

// eslint-disable-next-line n/no-sync -- one-time test key generation at load time
const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
process.env.JWT_PRIVATE_KEY = Buffer.from(privateKey).toString("base64");
process.env.JWT_PUBLIC_KEY = Buffer.from(publicKey).toString("base64");
process.env.PASSWORD_REHASH_ON_LOGIN = "false";
// Rate limits count in memory in tests, even when a developer has Upstash in their shell.
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
// Unit tests never reach a real database: a query a test forgot to mock fails on this
// unreachable address instead of reading the database named in .env.
process.env.DATABASE_URL = "postgres://unit-tests-mock-the-db@127.0.0.1:9/none";
process.env.DATABASE_URL_DIRECT = process.env.DATABASE_URL;
// No real email leaves a test run.
delete process.env.SMTP_HOST;
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;
