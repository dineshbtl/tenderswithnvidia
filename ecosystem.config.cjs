module.exports = {
  apps: [
    {
      name: "ocr-server",
      script: "ocr-server.py",
      interpreter: "./ocr-env/bin/python",
      cwd: __dirname,
      env: {
        OCR_PORT: "8100",
      },
      watch: false,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 2000,
    },
  ],
};
