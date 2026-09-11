import path from "path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig(() => {
  const isDocker = process.env.DOCKER === "true"

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      host: "0.0.0.0",
      port: 5173,
      // HMR WebSocket — clientPort = port exposé par Nginx (80) en Docker
      hmr: isDocker
        ? { host: "localhost", clientPort: 80 }
        : true,
      // Autorise les hôtes Docker
      allowedHosts: ["localhost", "nginx", "backend"],
    },
  }
})