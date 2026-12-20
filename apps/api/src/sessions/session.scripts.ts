export const ROTATE_REFRESH_TOKEN_SCRIPT = `
  local key = KEYS[1]
  local oldHash = ARGV[1]
  local newHash = ARGV[2]

  local rawSession = redis.call('GET', key)

  if not rawSession then
    return {'MISSING'}
  end

  local session = cjson.decode(rawSession)

  local ttl = redis.call('PTTL', key)

  if ttl < 1000 then
    redis.call('DEL', key)
    return {'EXPIRED'}
  end

  local usedHashes = session.usedRefreshTokenHashes or {}

  if usedHashes[oldHash] then
    redis.call('DEL', key)
    return {'REUSE_DETECTED'}
  end

  if session.refreshTokenHash ~= oldHash then
    return {'INVALID'}
  end

  local rotationCount = session.rotationCount or 0

  if rotationCount >= 2048 then
    redis.call('DEL', key)
    return {'ROTATION_LIMIT'}
  end

  usedHashes[oldHash] = true

  session.usedRefreshTokenHashes = usedHashes
  session.refreshTokenHash = newHash
  session.rotationCount = rotationCount + 1

  redis.call(
    'SET',
    key,
    cjson.encode(session),
    'XX',
    'KEEPTTL'
  )

  return {'ROTATED', session.userId, ttl}
`;


export const REVOKE_SESSION_SCRIPT = `
  local key = KEYS[1]
  local tokenHash = ARGV[1]

  local rawSession = redis.call('GET', key)

  if not rawSession then
    return 0
  end

  local session = cjson.decode(rawSession)

  local usedHashes = session.usedRefreshTokenHashes or {}

  if session.refreshTokenHash == tokenHash
    or usedHashes[tokenHash] then

    redis.call('DEL', key)
    return 1
  end

  return 0
`;