const crypto = require('crypto');

const TOKEN_COOKIE = 'crestar_session';
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7;

function base64url(value) {
    return Buffer.from(value).toString('base64url');
}

function hashPassword(password) {
    if (typeof password !== 'string' || password.length < 8) {
        throw new Error('password_too_short');
    }
    const salt = crypto.randomBytes(16);
    const hash = crypto.scryptSync(password, salt, 64);
    return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`;
}

function verifyPassword(password, storedHash) {
    if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
    const [algorithm, saltHex, hashHex] = storedHash.split(':');
    if (algorithm !== 'scrypt' || !saltHex || !hashHex) return false;
    try {
        const expected = Buffer.from(hashHex, 'hex');
        const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
        return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    } catch (_) {
        return false;
    }
}

function getSecret(config = {}) {
    const secret = process.env.JWT_SECRET || (config.auth && config.auth.jwtSecret);
    if (typeof secret !== 'string' || secret.length < 32 || /CHANGE|REPLACE|PUT_/i.test(secret)) {
        throw new Error('JWT secret is missing or insecure. Set auth.jwtSecret in config.json to a random value of at least 32 characters.');
    }
    return secret;
}

function signToken(payload, secret) {
    const now = Math.floor(Date.now() / 1000);
    const body = base64url(JSON.stringify({ ...payload, iat: now, exp: now + TOKEN_TTL_SECONDS }));
    const signature = crypto.createHmac('sha256', secret).update(body).digest('base64url');
    return `${body}.${signature}`;
}

function verifyToken(token, secret) {
    if (typeof token !== 'string') return null;
    const [body, signature] = token.split('.');
    if (!body || !signature) return null;
    const expected = crypto.createHmac('sha256', secret).update(body).digest();
    let actual;
    try { actual = Buffer.from(signature, 'base64url'); } catch (_) { return null; }
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
    try {
        const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
        if (!payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) return null;
        return payload;
    } catch (_) {
        return null;
    }
}

function parseCookies(header) {
    return String(header || '').split(';').reduce((cookies, part) => {
        const index = part.indexOf('=');
        if (index < 0) return cookies;
        const key = part.slice(0, index).trim();
        try { cookies[key] = decodeURIComponent(part.slice(index + 1).trim()); } catch (_) { cookies[key] = ''; }
        return cookies;
    }, {});
}

function cookieOptions() {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'Lax',
        path: '/',
        maxAge: TOKEN_TTL_SECONDS * 1000
    };
}

function publicUser(user) {
    if (!user) return null;
    const { passwordHash, ...safeUser } = user;
    return safeUser;
}

module.exports = {
    TOKEN_COOKIE,
    hashPassword,
    verifyPassword,
    getSecret,
    signToken,
    verifyToken,
    parseCookies,
    cookieOptions,
    publicUser
};
