/*
 * Database connection settings.
 * ------------------------------------------------------------------
 * You usually do NOT need to change anything here: on start-up the app
 * tries the usual SQL Server addresses with your Windows login, and finds
 * the database whose name starts with "LocalDeliveryMarketplace".
 *
 * Change these only if the automatic search does not find your server.
 * You can also set them as environment variables (same names).
 */
module.exports = {
  // e.g. 'localhost\\SQLEXPRESS', 'localhost', '(localdb)\\MSSQLLocalDB'. Empty = try all of them.
  DB_SERVER: process.env.DB_SERVER || '',

  // e.g. 'LocalDeliveryMarketplace_Team_56'. Empty = find it automatically.
  DB_NAME: process.env.DB_NAME || '',

  // Leave both empty to sign in with your Windows account (recommended).
  // Fill them to use SQL Server authentication instead (e.g. user 'sa').
  DB_USER: process.env.DB_USER || '',
  DB_PASSWORD: process.env.DB_PASSWORD || '',

  // Port used only with SQL Server authentication when DB_SERVER has no instance name.
  DB_PORT: parseInt(process.env.DB_PORT || '1433', 10),

  PORT: parseInt(process.env.PORT || '5056', 10),
  SESSION_SECRET: process.env.SESSION_SECRET || 'team56-localdel-milestone3-secret'
};
