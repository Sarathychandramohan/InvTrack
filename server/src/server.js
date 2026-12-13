const http = require('http');
const app = require('./app');
const environment = require('./config/environment');
const { connectDatabase, disconnectDatabase } = require('./config/database');

async function startServer() {
  await connectDatabase();

  const server = http.createServer(app);
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(environment.PORT, resolve);
    });
  } catch (error) {
    try {
      await disconnectDatabase();
    } catch (disconnectError) {
      console.error('Database cleanup after startup failure failed:', disconnectError);
    }
    throw error;
  }

  console.log(`InvTrack API listening on port ${environment.PORT}`);

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received; shutting down`);
    server.close(async (error) => {
      try {
        await disconnectDatabase();
      } catch (disconnectError) {
        console.error('Database shutdown failed:', disconnectError);
        process.exitCode = 1;
      }
      if (error) {
        console.error('HTTP shutdown failed:', error);
        process.exitCode = 1;
      }
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  return server;
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Server startup failed:', error);
    process.exitCode = 1;
  });
}

module.exports = { startServer };
