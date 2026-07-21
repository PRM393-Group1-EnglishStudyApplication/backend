import dns from "node:dns";
import mongoose from "mongoose";
import { env } from "./env.js";

// Some ISP DNS servers (e.g. Viettel) refuse the SRV/TXT lookups that
// mongodb+srv:// connection strings require, so resolve via public DNS.
dns.setServers(["8.8.8.8", "1.1.1.1"]);

export async function connectDB(): Promise<void> {
  await mongoose.connect(env.databaseUrl);
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
