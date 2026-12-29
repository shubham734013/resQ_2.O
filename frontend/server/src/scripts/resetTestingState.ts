import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { EmergencyRequestModel } from '../models/EmergencyRequest.js';
import { EmergencyStatusHistoryModel } from '../models/EmergencyStatusHistory.js';
import { TripModel } from '../models/Trip.js';
import { DispatchJobModel } from '../models/DispatchJob.js';
import { HospitalPatientModel } from '../models/HospitalPatient.js';
import { HospitalCareRequestModel } from '../models/HospitalCareRequest.js';
import { HospitalAppointmentModel } from '../models/HospitalAppointment.js';
import { HospitalCareNotificationModel } from '../models/HospitalCareNotification.js';
import { HospitalCoordinationNotificationModel } from '../models/HospitalCoordinationNotification.js';
import { AmbulanceDriverModel } from '../models/AmbulanceDriver.js';
import { AmbulanceModel } from '../models/Ambulance.js';

async function resetTestingState() {
  await connectDatabase();
  console.log('🔄 Performing full clean reset of all ResQ requests, trips, and notifications...');

  // 1. Delete all emergency requests & status history
  const deletedEmergencies = await EmergencyRequestModel.deleteMany({});
  const deletedHistory = await EmergencyStatusHistoryModel.deleteMany({});
  console.log(`  ✓ Cleared all emergency requests: ${deletedEmergencies.deletedCount} (history: ${deletedHistory.deletedCount})`);

  // 2. Delete all trips
  const deletedTrips = await TripModel.deleteMany({});
  console.log(`  ✓ Cleared all trips: ${deletedTrips.deletedCount}`);

  // 3. Delete all dispatch jobs
  const deletedJobs = await DispatchJobModel.deleteMany({});
  console.log(`  ✓ Cleared all dispatch jobs: ${deletedJobs.deletedCount}`);

  // 4. Clear all hospital patient intake cases, care requests, appointments, and notifications
  const deletedPatients = await HospitalPatientModel.deleteMany({});
  const deletedCareRequests = await HospitalCareRequestModel.deleteMany({});
  const deletedAppointments = await HospitalAppointmentModel.deleteMany({});
  const deletedCareNotifications = await HospitalCareNotificationModel.deleteMany({});
  const deletedCoordNotifications = await HospitalCoordinationNotificationModel.deleteMany({});
  console.log(`  ✓ Cleared hospital intake cases: ${deletedPatients.deletedCount}, care requests: ${deletedCareRequests.deletedCount}, appointments: ${deletedAppointments.deletedCount}`);
  console.log(`  ✓ Cleared notifications (care: ${deletedCareNotifications.deletedCount}, coordination: ${deletedCoordNotifications.deletedCount})`);

  // 5. Set unattended/other drivers OFFLINE so they don't intercept demo.driver@resq.local offers,
  //    and restore primary demo driver (demo.driver@resq.local) to ONLINE and on-duty.
  const offlineOthers = await AmbulanceDriverModel.updateMany(
    { email: { $ne: 'demo.driver@resq.local' } },
    {
      $set: {
        availabilityStatus: 'OFFLINE',
        isOnDuty: false,
      },
      $unset: {
        dispatchReservationId: 1,
        dispatchReservationExpiresAt: 1,
      },
    }
  );
  const onlineDemoDriver = await AmbulanceDriverModel.updateOne(
    { email: 'demo.driver@resq.local' },
    {
      $set: {
        availabilityStatus: 'ONLINE',
        isOnDuty: true,
        registeredLatitude: 26.8950,
        registeredLongitude: 75.8020,
      },
      $unset: {
        dispatchReservationId: 1,
        dispatchReservationExpiresAt: 1,
      },
    }
  );
  console.log(`  ✓ Set primary demo.driver@resq.local ONLINE (on-duty): ${onlineDemoDriver.modifiedCount} (other drivers set OFFLINE: ${offlineOthers.modifiedCount})`);

  // 6. Restore verified ambulances to AVAILABLE with fresh location
  const updatedAmbulances = await AmbulanceModel.updateMany(
    { accountStatus: 'ACTIVE', verificationStatus: 'VERIFIED' },
    {
      $set: {
        currentStatus: 'AVAILABLE',
        currentLatitude: 26.8950,
        currentLongitude: 75.8020,
        locationUpdatedAt: new Date(),
        location: { type: 'Point', coordinates: [75.8020, 26.8950] },
      },
      $unset: {
        dispatchReservationId: 1,
        dispatchReservationExpiresAt: 1,
      },
    }
  );
  console.log(`  ✓ Restored verified ambulances to AVAILABLE: ${updatedAmbulances.modifiedCount}`);

  console.log('\n======================================================');
  console.log('✅ FRESH TEST ENVIRONMENT READY!');
  console.log('You can now log in as Citizen (demo.user@resq.local),');
  console.log('Driver (demo.driver@resq.local), and Hospital (demo.hospital@resq.local)');
  console.log('to test the complete emergency request flow from scratch.');
  console.log('======================================================');

  await disconnectDatabase();
}

resetTestingState().catch((err) => {
  console.error('Reset failed:', err);
  process.exit(1);
});
