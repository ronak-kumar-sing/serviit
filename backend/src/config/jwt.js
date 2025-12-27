module.exports = {
  accessToken: {
    secret: process.env.JWT_ACCESS_SECRET || 'dev_access_secret_change_in_production',
    expiry: process.env.JWT_ACCESS_EXPIRY || '15m', // 15 minutes
  },
  refreshToken: {
    secret: process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret_change_in_production',
    expiry: process.env.JWT_REFRESH_EXPIRY || '7d', // 7 days
  },
};
