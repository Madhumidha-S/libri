const jwt = require("jsonwebtoken");

function signAccessToken(payload) {
    return jwt.sign(
        payload,
        process.env.ACCESS_TOKEN_SECRET,
        {
            expiresIn: process.env.ACCESS_TOKEN_EXPIRES || "15m"
        }
    );
}

function verifyAccessToken(token) {
    return jwt.verify(
        token,
        process.env.ACCESS_TOKEN_SECRET
    );
}

function signRefreshToken(payload) {
    return jwt.sign(
        payload,
        process.env.REFRESH_TOKEN_SECRET,
        {
            expiresIn: process.env.REFRESH_TOKEN_EXPIRES || "7d"
        }
    );
}

function verifyRefreshToken(token) {
    return jwt.verify(
        token,
        process.env.REFRESH_TOKEN_SECRET
    );
}

module.exports = {
    signAccessToken,
    verifyAccessToken,
    signRefreshToken,
    verifyRefreshToken
};