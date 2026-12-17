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

  -- Check whether token was previously consumed
  if usedHashes[oldHash] then
    redis.call('DEL', key)
    return {'REUSE_DETECTED'}
  end

  -- Reject random or invalid tokens
  if session.refreshTokenHash ~= oldHash then
    return {'INVALID'}
  end

  local rotationCount = session.rotationCount or 0

  -- Bound session history size
  if rotationCount >= 2048 then
    redis.call('DEL', key)
    return {'ROTATION_LIMIT'}
  end

  -- Remember consumed token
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