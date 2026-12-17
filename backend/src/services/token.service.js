const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const config = require("../config/env");

const ALGORITHM = "RS256";

// cid is null for a Super Admin, who belongs to no company.
function signAccessToken(userDto) {
  const claims = {
    cid: userDto.companyId ?? null,
    rid: userDto.roleId,
    role: userDto.roleCode,
  };
  // Only "change password" is allowed until the user replaces a password an admin set.
  if (userDto.mustChangePassword) claims.pwc = true;
  return jwt.sign(claims, config.jwt.privateKey, {
    algorithm: ALGORITHM,
    subject: String(userDto.id),
    jwtid: crypto.randomUUID(),
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    expiresIn: config.jwt.accessTtlSeconds,
  });
}

function verifyAccessToken(token) {
  return jwt.verify(token, config.jwt.publicKey, {
    algorithms: [ALGORITHM],
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
  });
}

// "View as admin": a Super Admin looks at a company as its Company Admin, read-only. The token
// names the admin (sub, cid, rid, role) and the Super Admin (act); it is signed for its own
// audience, so it can never pass as a sign-in token (or the other way round). view: { actorId,
// actorName, adminId, adminName, roleId, companyId, companyName, reason }.
const VIEW_AS_AUDIENCE_SUFFIX = ":view-as";

function signViewAsToken(view, ttlSeconds) {
  return jwt.sign({
    cid: view.companyId,
    rid: view.roleId,
    role: "ADMIN",
    act: view.actorId,
    an: view.actorName,
    un: view.adminName,
    cn: view.companyName,
    rsn: view.reason,
  }, config.jwt.privateKey, {
    algorithm: ALGORITHM,
    subject: String(view.adminId),
    jwtid: crypto.randomUUID(),
    issuer: config.jwt.issuer,
    audience: `${config.jwt.audience}${VIEW_AS_AUDIENCE_SUFFIX}`,
    expiresIn: ttlSeconds,
  });
}

function verifyViewAsToken(token) {
  return jwt.verify(token, config.jwt.publicKey, {
    algorithms: [ALGORITHM],
    issuer: config.jwt.issuer,
    audience: `${config.jwt.audience}${VIEW_AS_AUDIENCE_SUFFIX}`,
  });
}

function generateRefreshToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function hashRefreshToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
  signViewAsToken,
  verifyViewAsToken,
  generateRefreshToken,
  hashRefreshToken,
};
