// test-only env; nothing here reaches a real service
process.env.ACCESS_TOKEN = "test-access-secret";
process.env.REFRESH_TOKEN = "test-refresh-secret";
process.env.ACTIVATION_SECRET = "test-activation-secret-at-least-32-characters";
process.env.JWT_ISSUER = "super100";
process.env.JWT_AUDIENCE = "super100-api";
process.env.REDIS_URL = "redis://unused-in-tests";
process.env.ZOOM_ACCOUNT_ID = "x";
process.env.ZOOM_CLIENT_ID = "x";
process.env.ZOOM_CLIENT_SECRET = "x";
process.env.ZOOM_SDK_KEY = "x";
process.env.ZOOM_SDK_SECRET = "x";
process.env.MEDIA_API_KEY = "x";
process.env.VDOCIPHER_API_SECRET = "test-vdocipher-secret";
process.env.KHALTI_SECRET_KEY = "test-khalti-secret";
if (!process.env.DEBUG_TESTS) console.error = () => undefined;
