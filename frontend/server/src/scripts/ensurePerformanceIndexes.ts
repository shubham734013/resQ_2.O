import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { EmergencyRequestModel } from '../models/EmergencyRequest.js';
import { HospitalModel } from '../models/Hospital.js';
import { DispatchJobModel } from '../models/DispatchJob.js';

export const ensurePerformanceIndexes = async () => {
  await Promise.all([
    EmergencyRequestModel.createIndexes(),
    HospitalModel.createIndexes(),
    DispatchJobModel.createIndexes(),
  ]);
};

if (import.meta.url === `file://${process.argv[1]}`) {
  (async () => {
    await mongoose.connect(env.MONGODB_URI);
    await ensurePerformanceIndexes();
    console.log('Performance indexes ensured.');
    await mongoose.disconnect();
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
