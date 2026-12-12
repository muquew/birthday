import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/xingxing/",
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "lunar", test: /node_modules[\\/]lunar-javascript[\\/]/ },
            { name: "vendor", test: /node_modules[\\/](react|react-dom|react-router-dom|scheduler)[\\/]/ }
          ]
        }
      }
    }
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/xingxing/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true
      }
    }
  }
});
