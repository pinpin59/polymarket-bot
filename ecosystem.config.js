module.exports = {
  apps: [
    {
      name: "polymarket-discord-bot",
      script: "index.js",
      watch: true, // Active le hot reload
      ignore_watch: ["node_modules", "logs", "*.log"], // Ignorer ces dossiers
      watch_options: {
        followSymlinks: false,
      },
      env: {
        NODE_ENV: "production",
      },
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      error_file: "./logs/pm2-error.log",
      out_file: "./logs/pm2-out.log",
      log_file: "./logs/pm2-combined.log",
      time: true,
    },
  ],
};
